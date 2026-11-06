import json
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import AssessmentType, InteractionActor, InteractionType
from schemas.clinical.cbd import CBDCasePresentation, CBDDraftRequest
from services.clinical import assessment_interaction_service, cbd_policy
from services.clinical.assessment_workflow_service import AssessmentWorkflowService, WorkflowInput, WorkflowReservation
from services.clinical.cbd_policy import CBDAction
from services.clinical.errors import AssessmentVersionConflictError

class CBDWorkflowService(AssessmentWorkflowService[CBDAction]):
    assessment_type = AssessmentType.CBD
    policy = cbd_policy
    start_action = CBDAction.START_CBD

    async def _prepare_input(
        self, *, 
        session: ClinicalAssessmentSession, 
        action: CBDAction,
        content: str | None, 
        presentation_values: dict[str, str] | None, 
        timed_out: bool,
    ) -> WorkflowInput:
        if action != CBDAction.SUBMIT_CASE_PRESENTATION:
            return WorkflowInput()
        
        values = presentation_values or {}
        if timed_out:
            values = CBDDraftRequest(values=values, expected_revision=0).values
        else:
            values = CBDCasePresentation.model_validate(values).model_dump()

        values = {key: values[key] for key in CBDCasePresentation.model_fields if key in values}
        content = None
        if not timed_out or any(value.strip() for value in values.values()):
            content = json.dumps(values, ensure_ascii=False, separators=(",", ":"))

        existing = await ClinicalAssessmentInteraction.find_one({
            "session_id": session.id, "source_type": InteractionActor.LEARNER.value,
            "interaction_type": InteractionType.CASE_PRESENTATION.value,
        })

        if existing is not None and existing.content != content:
            if not timed_out:
                raise AssessmentVersionConflictError("A different case presentation has already been recorded")
            content = existing.content
            values = json.loads(content)
        return WorkflowInput(content=content, presentation_values=values, existing_interaction=existing)

    async def _record_input(
        self, *, 
        reservation: WorkflowReservation, 
        prepared: WorkflowInput, 
        actor_id: str, 
        timed_out: bool,
    ) -> ClinicalAssessmentInteraction | None:
        if prepared.content is None:
            return None
        
        if prepared.existing_interaction is not None:
            return prepared.existing_interaction
        
        return await assessment_interaction_service.append_interaction(
            session_id=reservation.session.id, 
            phase=reservation.transition.source.phase,
            source_type=InteractionActor.LEARNER, 
            source_user_id=actor_id,
            interaction_type=InteractionType.CASE_PRESENTATION, 
            content=prepared.content,
            metadata={"timed_out": timed_out},
        )
