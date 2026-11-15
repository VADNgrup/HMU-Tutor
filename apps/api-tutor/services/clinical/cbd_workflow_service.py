import json
from dataclasses import replace
from types import SimpleNamespace
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import AssessmentType, AssessmentPhase, InteractionActor, InteractionType
from services.clinical import assessment_interaction_service, assessment_session_service, cbd_policy
from services.clinical.assessment_workflow_service import AssessmentWorkflowService, WorkflowInput, WorkflowReservation
from services.clinical.cbd_policy import CBDAction
from services.clinical.cbd_service import load_config
from services.clinical.errors import AssessmentValidationError, AssessmentVersionConflictError

class CBDWorkflowService(AssessmentWorkflowService[CBDAction]):
    assessment_type = AssessmentType.CBD
    policy = cbd_policy
    start_action = CBDAction.START_DISCUSSION

    async def begin_evaluation(self, session):
        updated = await ClinicalAssessmentSession.get_motor_collection().update_one(
            {"_id": session.id, "version": session.version, "assessment_type": self.assessment_type.value,
             "phase": AssessmentPhase.CASE_DISCUSSION.value,
             "step": {"$in": ["GRADING_ANSWER", "EVALUATION_PROCESSING"]}},
            {"$set": {"step": "EVALUATION_PROCESSING", "updated_at": assessment_session_service.utc_now()}},
        )
        if not updated.matched_count:
            raise AssessmentVersionConflictError("CBD evaluation reservation has changed")
        session.step = "EVALUATION_PROCESSING"

    async def _load_reservation(self, *, session_id, action, reserved_version):
        reservation = await super()._load_reservation(
            session_id=session_id, action=action, reserved_version=reserved_version)
        if reservation is not None or action != CBDAction.SUBMIT_REASONING_ANSWER:
            return reservation
        session = await self._get_session(session_id)
        if (session.version != reserved_version or session.phase != AssessmentPhase.CASE_DISCUSSION
                or session.status != cbd_policy.DISCUSSION.status or session.step != "EVALUATION_PROCESSING"):
            return None
        transition = self.policy.get_transition(
            status=session.status, phase=session.phase, step="AWAITING_ANSWER", action=action)
        return WorkflowReservation(session=session, reserved_version=reserved_version, transition=replace(transition, processing_step="EVALUATION_PROCESSING"))

    async def _current_question(self, session, config):
        if config.mode == "advance":
            from pipelines.clinical.cbd.advance import question_at
            question = await question_at(session, session.current_question_index)
            return SimpleNamespace(code=question.metadata["question_code"],
                                   criterion_codes=question.metadata["target_criterion_codes"])
        criterion, question = [(criterion, question) for criterion in config.criterias
                               for question in criterion.questions or []][session.current_question_index]
        return SimpleNamespace(code=question.code, criterion_codes=[criterion.criterion_code])

    async def _prepare_input(self, *, session, action, content, presentation_values, timed_out):
        config = await load_config(session)
        if action == CBDAction.FINISH_DISCUSSION:
            if not timed_out:
                raise AssessmentValidationError("CBD discussion can only finish automatically at its deadline")
            draft = session.drafts.case_discussion
            if not draft.get("content", "").strip():
                return WorkflowInput()
            content = json.dumps(draft, ensure_ascii=False)
        elif action != CBDAction.SUBMIT_REASONING_ANSWER:
            return WorkflowInput()
        try:
            values = json.loads(content or "")
            question_code, answer = values["question_code"], values["content"].strip()
        except (ValueError, KeyError, TypeError, AttributeError) as error:
            raise AssessmentValidationError("A question code and answer are required") from error
        if not answer or len(answer) > 10000 or (config.mode == "basic" and session.current_question_index >= sum(len(criterion.questions or []) for criterion in config.criterias)):
            raise AssessmentValidationError("Invalid CBD answer")
        question = await self._current_question(session, config)
        if question.code != question_code:
            raise AssessmentVersionConflictError("Answer does not match the current CBD question")
        existing = await ClinicalAssessmentInteraction.find_one({
            "session_id": session.id, "source_type": InteractionActor.LEARNER.value,
            "interaction_type": InteractionType.REASONING_ANSWER.value, "metadata.question_code": question.code,
        })
        if existing is not None and existing.content != answer:
            if not timed_out:
                raise AssessmentVersionConflictError("A different answer has already been recorded for this question")
            answer = existing.content
        return WorkflowInput(content=answer, existing_interaction=existing)

    async def _record_input(self, *, reservation, prepared, actor_id, timed_out):
        if prepared.content is None:
            return None
        if prepared.existing_interaction is not None:
            return prepared.existing_interaction
        session = reservation.session
        config = await load_config(session)
        question = await self._current_question(session, config)
        return await assessment_interaction_service.append_interaction(
            session_id=session.id, phase=AssessmentPhase.CASE_DISCUSSION,
            source_type=InteractionActor.LEARNER, source_user_id=actor_id,
            interaction_type=InteractionType.REASONING_ANSWER, content=prepared.content,
            is_evidence=True, criterion_codes=question.criterion_codes,
            metadata={"question_code": question.code, "question_index": session.current_question_index,
                      "timed_out": timed_out,
                      "case_cbd_config_ref": session.case_cbd_config_ref.model_dump(mode="json")},
        )

    async def complete(self, reservation):
        action = reservation.transition.action
        if action not in {CBDAction.START_DISCUSSION, CBDAction.SUBMIT_REASONING_ANSWER, CBDAction.FINISH_DISCUSSION}:
            return await super().complete(reservation)
        session = reservation.session
        config = await load_config(session)
        index = session.current_question_index + (action == CBDAction.SUBMIT_REASONING_ANSWER)
        finished = index == sum(len(criterion.questions or []) for criterion in config.criterias) or action == CBDAction.FINISH_DISCUSSION
        if config.mode == "advance":
            from pipelines.clinical.cbd.advance import history, next_target
            from services.clinical import assessment_result_service
            result = await assessment_result_service.get_or_create_result(session)
            finished = bool(result.criterion_levels) or action == CBDAction.FINISH_DISCUSSION
            if not finished and action == CBDAction.SUBMIT_REASONING_ANSWER:
                finished = next_target(config, await history(session))[0] is None
        return await assessment_session_service.complete_transition(
            session_id=str(session.id), expected_version=reservation.reserved_version,
            processing_step=reservation.transition.processing_step,
            target_phase=AssessmentPhase.SELF_ASSESSMENT if finished else AssessmentPhase.CASE_DISCUSSION,
            target_step="AWAITING_SUBMISSION" if finished else "AWAITING_ANSWER",
            target_status=reservation.transition.target.status,
            mark_started=action == self.start_action, current_question_index=index,
            clear_draft_key="case_discussion" if action != self.start_action else None,
        )
