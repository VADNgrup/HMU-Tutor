from beanie import PydanticObjectId
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models import (
    AssessmentFeedback, ClinicalAssessmentRubric, 
    AssessmentPhase, InteractionActor, InteractionType, 
    ClinicalMedicalRecord
)
from pipelines.clinical.mini_cex import (
    AssessorDialoguePipeline,
    FeedbackActionPlanPipeline,
    HiddenEvaluationPipeline,
    InvestigationPipeline,
    MiniCEXContextBuilder,
    PatientEncounterPipeline,
    PhysicalExamPipeline,
)
from pipelines.result import PipelineResult
from services.clinical import (
    assessment_interaction_service,
    assessment_result_service,
    assessment_session_service,
)
from services.clinical.mini_cex_policy import MiniCEXAction
from services.clinical.mini_cex_workflow_service import MiniCEXWorkflowService
from services.clinical.scoring_service import CriterionEvaluationDraft, score_assessment
from services.llm.client import LLMClient

class ClinicalAssessmentCapability:
    name = "clinical_assessment"

    def __init__(self, llm: LLMClient) -> None:
        self._llm = llm
        self._workflow = MiniCEXWorkflowService()

    async def execute(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        action = MiniCEXAction(context.action or "")
        reserved_version = int(context.metadata["reserved_version"])
        try:
            result = await self._run(action, context, stream)
            session = await self._workflow.complete_reserved(
                session_id=context.session_id,
                action=action,
                reserved_version=reserved_version,
            )
            result.public_output["session"] = {
                "phase": session.phase.value,
                "step": session.step,
                "status": session.status.value,
                "version": session.version,
            }
            return result
        except BaseException:
            await self._workflow.fail_reserved(
                session_id=context.session_id,
                action=action,
                reserved_version=reserved_version,
            )
            raise

    async def _run(self, action: MiniCEXAction, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        session = await assessment_session_service.get_session(context.session_id)
        record = await ClinicalMedicalRecord.get(session.medical_record_id)
        rubric = await ClinicalAssessmentRubric.get(session.rubric_id)
        if record is None or rubric is None:
            raise RuntimeError("Pinned clinical case or rubric no longer exists")
        
        interactions = await assessment_interaction_service.list_interactions(session_id=context.session_id, limit=100)
        case = MiniCEXContextBuilder.build_assessor_case(record)

        if action in {MiniCEXAction.START_ENCOUNTER, MiniCEXAction.PATIENT_MESSAGE}:
            context.conversation_history = MiniCEXContextBuilder.build_patient_history(interactions)
            pipeline = PatientEncounterPipeline(self._llm, case.patient)

        elif action == MiniCEXAction.PHYSICAL_EXAM:
            pipeline = PhysicalExamPipeline(case.physical_examinations)

        elif action == MiniCEXAction.REQUEST_INVESTIGATION:
            pipeline = InvestigationPipeline(case.investigations)

        elif action in {MiniCEXAction.SUBMIT_CASE_PRESENTATION, MiniCEXAction.SUBMIT_REASONING_ANSWER}:
            context.conversation_history = MiniCEXContextBuilder.build_assessor_history(interactions)
            pipeline = AssessorDialoguePipeline(
                self._llm,
                case,
                rubric.criterias,
                MiniCEXContextBuilder.build_assessment_transcript(interactions),
            )

        elif action == MiniCEXAction.FINISH_REASONING:
            pipeline = HiddenEvaluationPipeline(
                self._llm,
                case,
                rubric.criterias,
                MiniCEXContextBuilder.build_assessment_transcript(interactions),
            )
        elif action == MiniCEXAction.GENERATE_FEEDBACK:

            result_document = await assessment_result_service.get_result_by_session_id(context.session_id)
            if result_document.learner_self_assessment is None:
                raise RuntimeError("Learner self-assessment is required")
            pipeline = FeedbackActionPlanPipeline(
                self._llm,
                result_document.criterion_scores,
                result_document.learner_self_assessment,
            )
        else:
            raise ValueError(f"Unsupported executable action: {action.value}")

        result = await pipeline.run(context, stream)
        await self._persist(action, session, rubric, interactions, result)
        return result

    async def _persist(self, action, session, rubric, interactions, result: PipelineResult) -> None:
        if action in {
            MiniCEXAction.START_ENCOUNTER,
            MiniCEXAction.PATIENT_MESSAGE,
            MiniCEXAction.PHYSICAL_EXAM,
            MiniCEXAction.REQUEST_INVESTIGATION,
            MiniCEXAction.SUBMIT_CASE_PRESENTATION,
            MiniCEXAction.SUBMIT_REASONING_ANSWER,
        }:
            output = result.public_output
            await assessment_interaction_service.append_interaction(
                session_id=session.id,
                phase=(
                    AssessmentPhase.CASE_PRESENTATION
                    if action in {MiniCEXAction.SUBMIT_CASE_PRESENTATION, MiniCEXAction.SUBMIT_REASONING_ANSWER}
                    else AssessmentPhase.CLINICAL_ENCOUNTER
                ),
                source_type=InteractionActor(output["actor"]),
                interaction_type=InteractionType(output["interaction_type"]),
                content=output["content"],
                criterion_codes=output.get("criterion_codes", []),
            )
            return

        result_document = await assessment_result_service.get_or_create_result(session)
        if action == MiniCEXAction.FINISH_REASONING:
            drafts = [CriterionEvaluationDraft(**item) for item in result.private_output["evaluations"]]
            scoring = score_assessment(
                criteria=list(rubric.criterias),
                evaluations=drafts,
                interaction_ids_by_sequence={
                    item.sequence_number: PydanticObjectId(item.id) for item in interactions
                },
            )
            await assessment_result_service.save_scoring_result(
                result_id=result_document.id,
                expected_version=result_document.version,
                scoring=scoring,
            )
        elif action == MiniCEXAction.GENERATE_FEEDBACK:
            feedback_data = result.public_output["feedback"]
            await assessment_result_service.save_feedback_and_action_plan(
                result_id=result_document.id,
                expected_version=result_document.version,
                feedback=AssessmentFeedback(**feedback_data),
                action_plan=result.public_output["action_plan"],
            )
