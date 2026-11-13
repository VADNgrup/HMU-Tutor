from core.context import UnifiedContext
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.assessment_rubric import ClinicalAssessmentRubric
from models.clinical.assessment_result import AssessmentFeedback
from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType
from pipelines.result import PipelineResult
from pipelines.clinical.cbd.evaluation import CBDEvaluationPipeline
from pipelines.clinical.cbd.evaluation_context import build_evaluation_input
from pipelines.clinical.mini_cex.feedback_action_plan import FeedbackActionPlanPipeline
from schemas.theory_test.sa_grading import SAGradingRequest
from services.clinical import assessment_interaction_service, assessment_result_service
from services.clinical.cbd_service import load_config, question_response, build_case
from services.clinical.cbd_policy import CBDAction
from services.clinical.cbd_workflow_service import CBDWorkflowService
from services.clinical.evaluation_service import validate_evaluation
from services.clinical.assessment_timing_service import is_expired


class CBDCapability:
    name = "cbd"

    def __init__(self, llm):
        self._llm = llm
        self._workflow = CBDWorkflowService()

    async def execute(self, context: UnifiedContext, stream):
        action = CBDAction(context.action or "")
        version = int(context.metadata["reserved_version"])
        try:
            session = await self._workflow._get_session(context.session_id)
            if session.version != version:
                raise ValueError("CBD execution reservation has changed")
            reservation = await self._workflow._load_reservation(
                session_id=context.session_id, action=action, reserved_version=version)
            if reservation is None:
                raise ValueError("CBD execution has no active reservation")
            result = await self._run(action, session, context, stream)
            reservation = await self._workflow._load_reservation(
                session_id=context.session_id, action=action, reserved_version=version)
            if reservation is None:
                raise ValueError("CBD execution reservation has changed")
            session = await self._workflow.complete(reservation)
            result.public_output["session"] = {"phase": session.phase.value, "step": session.step,
                                               "status": session.status.value, "version": session.version}
            return result
        except BaseException:
            await self._workflow.fail_reserved(session_id=context.session_id, action=action, reserved_version=version)
            raise

    async def _question(self, session, config, index):
        if config.mode == "advance":
            from pipelines.clinical.cbd.advance import generate
            return await generate(self._llm, session, config, index)
        question = [q for c in config.criterias for q in c.questions or []][index]
        existing = await ClinicalAssessmentInteraction.find_one({
            "session_id": session.id, "source_type": InteractionActor.AI_ASSESSOR.value,
            "metadata.question_code": question.code,
        })
        if existing is None:
            await assessment_interaction_service.append_interaction(
                session_id=session.id, phase=AssessmentPhase.CASE_DISCUSSION,
                source_type=InteractionActor.AI_ASSESSOR, interaction_type=InteractionType.MESSAGE,
                content=question.prompt,
                metadata={"question_code": question.code, "question_index": index,
                          "case_cbd_config_ref": session.case_cbd_config_ref.model_dump(mode="json")},
            )
        return question_response(config, index).model_dump(mode="json")

    async def _run(self, action, session, context, stream):
        config = await load_config(session)
        if action == CBDAction.START_DISCUSSION:
            return PipelineResult(pipeline_name="cbd_start", public_output={
                "case": (await build_case(session)).model_dump(mode="json"),
                "question": await self._question(session, config, 0),
            })
        
        if action == CBDAction.GENERATE_FEEDBACK:
            result_document = await assessment_result_service.get_result_by_session_id(context.session_id)
            if result_document.learner_self_assessment is None:
                raise ValueError("Learner self-assessment is required")
            if result_document.feedback is not None and result_document.action_plan:
                return PipelineResult(pipeline_name="cbd_feedback", public_output={
                    "feedback": result_document.feedback.model_dump(mode="json"), "action_plan": result_document.action_plan})
            result = await FeedbackActionPlanPipeline(self._llm, result_document.criterion_levels, result_document.learner_self_assessment, assessment_label="CBD").run(context, stream)
            await assessment_result_service.save_feedback_and_action_plan(
                result_id=result_document.id, expected_version=result_document.version,
                feedback=AssessmentFeedback(**result.public_output["feedback"]), action_plan=result.public_output["action_plan"])
            return result
        
        if config.mode == "advance" and action in {CBDAction.SUBMIT_REASONING_ANSWER, CBDAction.FINISH_DISCUSSION}:
            return await self._advance_answer(action, session, config, context, stream)

        if action == CBDAction.FINISH_DISCUSSION:
            if not context.metadata.get("timed_out") or not is_expired(session):
                raise ValueError("CBD timeout evaluation requires an expired discussion")
            answers = await ClinicalAssessmentInteraction.find({
                "session_id": session.id, "source_type": InteractionActor.LEARNER.value,
                "interaction_type": InteractionType.REASONING_ANSWER.value,
            }).to_list()
            questions = {q.code: q for c in config.criterias for q in c.questions or []}
            for answer in answers:
                question = questions.get(answer.metadata.get("question_code"))
                if question is None:
                    raise ValueError("Unknown CBD answer question")
                await self._grade_answer(answer, question)
            return await self._evaluate(session, config, context, stream, discussion_timed_out=True)
        
        if action != CBDAction.SUBMIT_REASONING_ANSWER:
            raise ValueError("Unsupported CBD executable action")
        question = [q for c in config.criterias for q in c.questions or []][session.current_question_index]
        answer = await ClinicalAssessmentInteraction.get(context.metadata["request_interaction_id"])
        if (answer is None or answer.session_id != session.id or answer.source_type != InteractionActor.LEARNER
                or answer.interaction_type != InteractionType.REASONING_ANSWER
                or answer.metadata.get("question_code") != question.code
                or answer.metadata.get("case_cbd_config_ref") != session.case_cbd_config_ref.model_dump(mode="json")):
            raise ValueError("CBD answer does not match current question")
        await self._grade_answer(answer, question)
        index = session.current_question_index + 1
        if index < sum(len(c.questions or []) for c in config.criterias):
            if is_expired(session):
                return PipelineResult(pipeline_name="cbd_answer", public_output={"status": "discussion_time_expired"})
            return PipelineResult(pipeline_name="cbd_answer", public_output={"question": await self._question(session, config, index)})
        return await self._evaluate(session, config, context, stream)

    async def _advance_answer(self, action, session, config, context, stream):
        from pipelines.clinical.cbd.advance import analyze, history, next_target, question_at
        timed_out = action == CBDAction.FINISH_DISCUSSION
        if timed_out and (not context.metadata.get("timed_out") or not is_expired(session)):
            raise ValueError("CBD timeout requires an expired discussion")
        if timed_out:
            answers = [x for x in await history(session) if x.source_type == InteractionActor.LEARNER
                       and x.interaction_type == InteractionType.REASONING_ANSWER]
        else:
            answer = await ClinicalAssessmentInteraction.get(context.metadata["request_interaction_id"])
            question = await question_at(session, session.current_question_index)
            if (answer is None or answer.session_id != session.id or answer.source_type != InteractionActor.LEARNER
                    or answer.interaction_type != InteractionType.REASONING_ANSWER
                    or answer.metadata.get("question_code") != question.metadata["question_code"]
                    or answer.metadata.get("case_cbd_config_ref") != session.case_cbd_config_ref.model_dump(mode="json")):
                raise ValueError("CBD advance answer does not match current question")
            answers = [answer]
        for answer in answers:
            await analyze(self._llm, session, config, answer)
        _, reason = next_target(config, await history(session))
        if timed_out or reason or is_expired(session):
            return await self._evaluate(session, config, context, stream,
                                        discussion_timed_out=timed_out or is_expired(session))
        return PipelineResult(pipeline_name="cbd_answer", public_output={
            "question": await self._question(session, config, session.current_question_index + 1)})

    async def _grade_answer(self, answer, question):
        if "sa_grade" not in answer.metadata:
            from services.theory_test.sa_grading_service import grade_answer, MODEL_NAME
            grade = await grade_answer(SAGradingRequest(answer_points=question.answer_points, student_answer=answer.content))
            answer.metadata.update(
                sa_grade=grade.model_dump(mode="json"), 
                grading_policy={"version": "sa-v1", "model": MODEL_NAME, "level_thresholds": [0.5, 0.7, 0.85]})
            await answer.save()

    async def _evaluate(self, session, config, context, stream, *, discussion_timed_out=False):
        await self._workflow.begin_evaluation(session)
        result_document = await assessment_result_service.get_or_create_result(session)
        if result_document.criterion_levels:
            return PipelineResult(pipeline_name="cbd_evaluation", public_output={"status": "evaluation_completed"})
        interactions = await ClinicalAssessmentInteraction.find({"session_id": session.id}).sort("sequence_number").to_list()
        rubric = await ClinicalAssessmentRubric.get(session.rubric_id)
        if rubric is None:
            raise ValueError("Pinned CBD rubric is unavailable")
        snapshot = build_evaluation_input(session=session, 
                                          config=config, 
                                          rubric=rubric, 
                                          interactions=interactions,
                                          discussion_timed_out=discussion_timed_out)
        if config.mode == "advance":
            snapshot.reference_data["case_context"] = (await build_case(session)).model_dump(mode="json")
        result = await CBDEvaluationPipeline(self._llm, snapshot).run(context, stream)
        evaluation = validate_evaluation(snapshot=snapshot, evaluations=result.private_output["evaluations"], interactions=interactions)
        await assessment_result_service.save_evaluation_result(
            result_id=result_document.id, expected_version=result_document.version, evaluation=evaluation)
        return result
