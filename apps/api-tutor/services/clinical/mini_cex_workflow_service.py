from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import AssessmentType, InteractionActor, InteractionType
from services.clinical import assessment_interaction_service, mini_cex_policy
from services.clinical.assessment_workflow_service import AssessmentWorkflowService, WorkflowInput, WorkflowReservation
from services.clinical.errors import AssessmentValidationError
from services.clinical.mini_cex_policy import MiniCEXAction


class MiniCEXWorkflowService(AssessmentWorkflowService[MiniCEXAction]):
    assessment_type = AssessmentType.MINI_CEX
    policy = mini_cex_policy
    start_action = MiniCEXAction.START_ENCOUNTER

    async def _prepare_input(
        self, *, 
        session: ClinicalAssessmentSession, 
        action: MiniCEXAction,
        content: str | None, 
        presentation_values: dict[str, str] | None, 
        timed_out: bool,
    ) -> WorkflowInput:
        return WorkflowInput(
            content=content,
            presentation_content=content if action == MiniCEXAction.SUBMIT_CASE_PRESENTATION else None,
        )

    async def _record_input(
        self, *, 
        reservation: WorkflowReservation, 
        prepared: WorkflowInput, 
        actor_id: str, 
        timed_out: bool,
    ) -> ClinicalAssessmentInteraction | None:
        if prepared.content is None:
            return None
        session = reservation.session
        timeout_key = (f"{session.phase.value}:{session.phase_expires_at.isoformat()}"
                       if timed_out and session.phase_expires_at else None)
        interaction = await ClinicalAssessmentInteraction.find_one({
            "session_id": session.id, "metadata.timeout_key": timeout_key,
        }) if timeout_key else None
        if interaction is not None:
            return interaction
        return await assessment_interaction_service.append_interaction(
            session_id=session.id, phase=reservation.transition.source.phase,
            source_type=InteractionActor.LEARNER, source_user_id=actor_id,
            interaction_type=self._interaction_type(reservation.transition.action),
            content=prepared.content, metadata={"timeout_key": timeout_key} if timeout_key else None,
        )

    def _interaction_type(self, action: MiniCEXAction) -> InteractionType:
        mapping = {
            MiniCEXAction.PATIENT_MESSAGE: InteractionType.MESSAGE,
            MiniCEXAction.PHYSICAL_EXAM: InteractionType.PHYSICAL_EXAM,
            MiniCEXAction.REQUEST_INVESTIGATION: InteractionType.CLINICAL_ACTION,
            MiniCEXAction.SUBMIT_CASE_PRESENTATION: InteractionType.CASE_PRESENTATION,
        }
        interaction_type = mapping.get(action)
        if interaction_type is None:
            raise AssessmentValidationError(f"Action {action.value} has no learner interaction")
        return interaction_type
