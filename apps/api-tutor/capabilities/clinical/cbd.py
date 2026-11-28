from dataclasses import replace
from core.context import UnifiedContext
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.assessment_result import AssessmentFeedback
from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType
from pipelines.result import PipelineResult
from pipelines.clinical.mini_cex.feedback_action_plan import FeedbackActionPlanPipeline
from schemas.theory_test.sa_grading import SAGradingRequest
from services.clinical import assessment_interaction_service, assessment_result_service
from services.clinical.cbd_service import load_config, question_response, build_case, current_question, generated_question_response
from services.clinical.cbd_policy import CBDAction
from services.clinical.cbd_workflow_service import CBDWorkflowService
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
            session = await self._workflow.complete(replace(reservation, timed_out=context.metadata.get("timed_out", False)))
            result.public_output["session"] = {"phase": session.phase.value, "step": session.step,
                                               "status": session.status.value, "version": session.version}
            return result
        except BaseException:
            await self._workflow.fail_reserved(session_id=context.session_id, action=action, reserved_version=version)
            raise

    async def _question(self, session, config, index, generation=1):
        question = config.questions[index]
        if config.mode == "advance":
            from pipelines.clinical.cbd.advance import generate_question
            code = f"{question.code}::generated::{generation}"
            existing = await ClinicalAssessmentInteraction.find_one({
                "session_id": session.id, 
                "source_type": InteractionActor.AI_ASSESSOR.value,
                "metadata.question_code": code,
            })
            if existing is None:
                generated = await generate_question(self._llm, session, config, index, generation,
                    (await build_case(session)).model_dump(mode="json"))
                existing = await assessment_interaction_service.append_interaction(
                    session_id=session.id, phase=AssessmentPhase.CASE_DISCUSSION,
                    source_type=InteractionActor.AI_ASSESSOR, interaction_type=InteractionType.MESSAGE,
                    content=generated.prompt,
                    metadata={"question_code": code, "question_index": index,
                              "base_question_code": question.code, "generation": generation,
                              "generated_question": generated.model_dump(mode="json"),
                              "case_cbd_config_ref": session.case_cbd_config_ref.model_dump(mode="json")},
                )
            return (await generated_question_response(session, code)).model_dump(mode="json")
        existing = await ClinicalAssessmentInteraction.find_one({
            "session_id": session.id, 
            "source_type": InteractionActor.AI_ASSESSOR.value,
            "metadata.question_code": question.code,
        })
        if existing is None:
            await assessment_interaction_service.append_interaction(
                session_id=session.id, phase=AssessmentPhase.CASE_DISCUSSION,
                source_type=InteractionActor.AI_ASSESSOR, interaction_type=InteractionType.MESSAGE,
                content=question.prompt,
                metadata={"question_code": question.code, 
                          "question_index": index,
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
            result = await FeedbackActionPlanPipeline(self._llm, result_document.competency_scores, result_document.learner_self_assessment, assessment_label="CBD").run(context, stream)
            await assessment_result_service.save_feedback_and_action_plan(
                result_id=result_document.id, expected_version=result_document.version,
                feedback=AssessmentFeedback(**result.public_output["feedback"]), action_plan=result.public_output["action_plan"])
            return result
        
        if action == CBDAction.FINISH_DISCUSSION:
            if not context.metadata.get("timed_out") or not is_expired(session):
                raise ValueError("CBD timeout evaluation requires an expired discussion")
            answers = await ClinicalAssessmentInteraction.find({
                "session_id": session.id, "source_type": InteractionActor.LEARNER.value,
                "interaction_type": InteractionType.REASONING_ANSWER.value,
            }).to_list()
            questions = {q.code: q for q in config.questions}
            for answer in answers:
                question = (await self._generated_question(session, answer.metadata["question_code"])
                            if config.mode == "advance" else questions.get(answer.metadata.get("question_code")))
                if question is None:
                    raise ValueError("Unknown CBD answer question")
                await self._grade_answer(answer, question)
            return await self._evaluate(session, config, context, stream, discussion_timed_out=True)
        
        if action != CBDAction.SUBMIT_REASONING_ANSWER:
            raise ValueError("Unsupported CBD executable action")
        question = await current_question(session, config)
        answer = await ClinicalAssessmentInteraction.get(context.metadata["request_interaction_id"])
        if (answer is None or answer.session_id != session.id or answer.source_type != InteractionActor.LEARNER
                or answer.interaction_type != InteractionType.REASONING_ANSWER
                or answer.metadata.get("question_code") != question.code
                or answer.metadata.get("case_cbd_config_ref") != session.case_cbd_config_ref.model_dump(mode="json")):
            raise ValueError("CBD answer does not match current question")
        await self._grade_answer(answer, question)
        if is_expired(session):
            return await self._evaluate(session, config, context, stream, discussion_timed_out=True)
        index = session.current_question_index + 1
        generation = 1
        if config.mode == "advance":
            from pipelines.clinical.cbd.advance import grade_progress
            root = config.questions[session.current_question_index]
            if "advance_grade" not in answer.metadata:
                decision = await grade_progress(self._llm, session, root,
                    (await build_case(session)).model_dump(mode="json"))
                answer.metadata["advance_grade"] = decision.model_dump(mode="json")
                await answer.save()
            asked = await ClinicalAssessmentInteraction.find_one({
                "session_id": session.id, "source_type": InteractionActor.AI_ASSESSOR.value,
                "metadata.question_code": question.code,
            })
            if not answer.metadata["advance_grade"]["achieved"] and asked.metadata["generation"] < config.max_generate_question:
                index = session.current_question_index
                generation = asked.metadata["generation"] + 1
        if is_expired(session):
            return await self._evaluate(session, config, context, stream, discussion_timed_out=True)
        if index < len(config.questions):
            next_question = await self._question(session, config, index, generation)
            if is_expired(session):
                return await self._evaluate(session, config, context, stream, discussion_timed_out=True)
            return PipelineResult(pipeline_name="cbd_answer", public_output={"question": next_question})
        return await self._evaluate(session, config, context, stream)

    async def _generated_question(self, session, code):
        from models.clinical.case_cbd_config import CBDQuestion
        interaction = await ClinicalAssessmentInteraction.find_one({
            "session_id": session.id, "source_type": InteractionActor.AI_ASSESSOR.value,
            "metadata.question_code": code,
        })
        if interaction is None:
            raise ValueError("Generated CBD question is unavailable")
        return CBDQuestion.model_validate(interaction.metadata["generated_question"])

    async def _grade_answer(self, answer, question):
        if "sa_grade" not in answer.metadata:
            from services.theory_test.sa_grading_service import grade_answer, MODEL_NAME
            grade = await grade_answer(SAGradingRequest(answer_points=question.answer_points, student_answer=answer.content))
            answer.metadata.update(
                sa_grade=grade.model_dump(mode="json"), 
                grading_policy={"version": "sa-v1", "model": MODEL_NAME, "level_thresholds": [0.5, 0.7, 0.85]})
            await answer.save()

    async def _evaluate(self, session, config, context, stream, *, discussion_timed_out=False):
        context.metadata["timed_out"] = discussion_timed_out
        await self._workflow.begin_evaluation(session)
        result_document = await assessment_result_service.get_or_create_result(session)
        if result_document.cbd_form is not None:
            return PipelineResult(pipeline_name="cbd_evaluation", public_output={"status": "evaluation_completed"})
        from pipelines.clinical.cbd.evaluation import evaluate_basic
        interactions = await ClinicalAssessmentInteraction.find({"session_id": session.id}).sort("sequence_number").to_list()
        scores, form = await evaluate_basic(self._llm, session, config, interactions,
                                           (await build_case(session)).model_dump(mode="json"))
        await assessment_result_service._atomic_update(
            result_id=result_document.id, expected_version=result_document.version,
            required_statuses=[result_document.status],
            fields={"competency_scores": [s.model_dump() for s in scores], "cbd_form": form})
        return PipelineResult(pipeline_name="cbd_evaluation", public_output={"status": "evaluation_completed"})
