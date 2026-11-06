from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models import (
    AssessmentFeedback, ClinicalAssessmentRubric, 
    AssessmentPhase, InteractionActor, InteractionType, 
    ClinicalMedicalRecord, AssessmentType
)
from pipelines.clinical.mini_cex import (
    FeedbackActionPlanPipeline,
    MiniCEXEvaluationPipeline,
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
from services.clinical.evaluation_service import validate_evaluation
from pipelines.clinical.mini_cex.evaluation_context import build_evaluation_input
from services.llm.client import LLMClient
from pipelines.clinical.mini_cex.clinical_lookup import build_lookup_facts, build_case_actions
from services.clinical.case_minicex_config_service import load_pinned

class MiniCEXCapability:
    name = "mini_cex"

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
        if session.assessment_type != AssessmentType.MINI_CEX:
            raise ValueError("Mini-CEX handler requires a Mini-CEX session")
        record = await ClinicalMedicalRecord.get(session.medical_record_id)
        rubric = await ClinicalAssessmentRubric.get(session.rubric_id)
        if record is None or rubric is None:
            raise RuntimeError("Pinned clinical case or rubric no longer exists")
        if session.case_minicex_config_ref is None:
            raise RuntimeError("Mini-CEX session has no pinned case config")
        config = await load_pinned(session.case_minicex_config_ref)
        
        interactions = []
        while True:
            page = await assessment_interaction_service.list_interactions(
                session_id=context.session_id, offset=len(interactions), limit=100
            )
            interactions.extend(page)
            if len(page) < 100:
                break
        case = MiniCEXContextBuilder.build_assessor_case(record)
        snapshot = None

        if action in {MiniCEXAction.START_ENCOUNTER, MiniCEXAction.PATIENT_MESSAGE}:
            context.conversation_history = MiniCEXContextBuilder.build_patient_history(interactions)
            pipeline = PatientEncounterPipeline(self._llm, case.patient)

        elif action == MiniCEXAction.PHYSICAL_EXAM:
            pipeline = PhysicalExamPipeline(self._llm, session.case_minicex_config_ref,
                                            build_lookup_facts(record.clinical_examination.objective_finding),
                                            build_case_actions(record.clinical_examination.objective_finding))

        elif action == MiniCEXAction.REQUEST_INVESTIGATION:
            pipeline = InvestigationPipeline(self._llm, session.case_minicex_config_ref,
                                             build_lookup_facts(record.clinical_examination.objective_finding),
                                            build_case_actions(record.clinical_examination.objective_finding))

        elif action == MiniCEXAction.SUBMIT_CASE_PRESENTATION:
            snapshot = build_evaluation_input(
                session=session, rubric=rubric, record=record, interactions=interactions,
                case_config=config,
                presentation_timed_out=context.metadata.get("timed_out", False),
            )
            pipeline = MiniCEXEvaluationPipeline(self._llm, snapshot)
        elif action == MiniCEXAction.GENERATE_FEEDBACK:

            result_document = await assessment_result_service.get_result_by_session_id(context.session_id)
            if result_document.learner_self_assessment is None:
                raise RuntimeError("Learner self-assessment is required")
            pipeline = FeedbackActionPlanPipeline(
                self._llm,
                result_document.criterion_levels,
                result_document.learner_self_assessment,
            )
        else:
            raise ValueError(f"Unsupported executable action: {action.value}")

        result = await pipeline.run(context, stream)
        if "lookup" in result.private_output:
            result.private_output["request_interaction_id"] = context.metadata.get("request_interaction_id")
        await self._persist(action, session, rubric, interactions, result, snapshot=snapshot)
        return result

    async def _persist(self, action, session, rubric, interactions, result: PipelineResult, *, snapshot=None) -> None:
        if action in {
            MiniCEXAction.START_ENCOUNTER,
            MiniCEXAction.PATIENT_MESSAGE,
            MiniCEXAction.PHYSICAL_EXAM,
            MiniCEXAction.REQUEST_INVESTIGATION,
        }:
            output = result.public_output
            await assessment_interaction_service.append_interaction(
                session_id=session.id,
                phase=AssessmentPhase.CLINICAL_ENCOUNTER,
                source_type=InteractionActor(output["actor"]),
                interaction_type=InteractionType(output["interaction_type"]),
                content=output["content"],
                criterion_codes=output.get("criterion_codes", []),
                metadata=result.private_output if "lookup" in result.private_output else None,
            )
            return

        if action == MiniCEXAction.SUBMIT_CASE_PRESENTATION:
            if snapshot is None or snapshot.session_id != str(session.id):
                raise ValueError("Evaluation snapshot is missing or belongs to another session")
            evaluation = validate_evaluation(
                snapshot=snapshot, evaluations=result.private_output["evaluations"], interactions=interactions,
            )
            result_document = await assessment_result_service.get_or_create_result(session)
            await assessment_result_service.save_evaluation_result(
                result_id=result_document.id,
                expected_version=result_document.version,
                evaluation=evaluation,
            )
        elif action == MiniCEXAction.GENERATE_FEEDBACK:
            result_document = await assessment_result_service.get_or_create_result(session)
            feedback_data = result.public_output["feedback"]
            await assessment_result_service.save_feedback_and_action_plan(
                result_id=result_document.id,
                expected_version=result_document.version,
                feedback=AssessmentFeedback(**feedback_data),
                action_plan=result.public_output["action_plan"],
            )
