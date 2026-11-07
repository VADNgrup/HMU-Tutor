import json
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.enums import AssessmentType, AssessmentPhase, InteractionActor, InteractionType
from services.clinical import assessment_interaction_service, assessment_session_service, cbd_policy
from services.clinical.assessment_workflow_service import AssessmentWorkflowService, WorkflowInput
from services.clinical.cbd_policy import CBDAction
from services.clinical.cbd_service import load_config
from services.clinical.errors import AssessmentValidationError, AssessmentVersionConflictError

class CBDWorkflowService(AssessmentWorkflowService[CBDAction]):
    assessment_type = AssessmentType.CBD
    policy = cbd_policy
    start_action = CBDAction.START_CBD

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
        if not answer or len(answer) > 10000 or session.current_question_index >= len(config.questions):
            raise AssessmentValidationError("Invalid CBD answer")
        question = config.questions[session.current_question_index]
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
        question = config.questions[session.current_question_index]
        return await assessment_interaction_service.append_interaction(
            session_id=session.id, phase=AssessmentPhase.CASE_DISCUSSION,
            source_type=InteractionActor.LEARNER, source_user_id=actor_id,
            interaction_type=InteractionType.REASONING_ANSWER, content=prepared.content,
            is_evidence=True, criterion_codes=[question.criterion_code],
            metadata={"question_code": question.code, "question_index": session.current_question_index,
                      "timed_out": timed_out,
                      "case_cbd_config_ref": session.case_cbd_config_ref.model_dump(mode="json")},
        )

    async def complete(self, reservation):
        action = reservation.transition.action
        if action not in {CBDAction.START_CBD, CBDAction.SUBMIT_REASONING_ANSWER, CBDAction.FINISH_DISCUSSION}:
            return await super().complete(reservation)
        session = reservation.session
        config = await load_config(session)
        index = session.current_question_index + (action == CBDAction.SUBMIT_REASONING_ANSWER)
        finished = index == len(config.questions) or action == CBDAction.FINISH_DISCUSSION
        return await assessment_session_service.complete_transition(
            session_id=str(session.id), expected_version=reservation.reserved_version,
            processing_step=reservation.transition.processing_step,
            target_phase=AssessmentPhase.SELF_ASSESSMENT if finished else AssessmentPhase.CASE_DISCUSSION,
            target_step="AWAITING_SUBMISSION" if finished else "AWAITING_ANSWER",
            target_status=reservation.transition.target.status,
            mark_started=action == self.start_action, current_question_index=index,
            clear_draft_key="case_discussion" if action != self.start_action else None,
        )
