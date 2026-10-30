from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import AssessmentPhase, SessionStatus
from models.clinical.medical_record import ClinicalMedicalRecord
from schemas.clinical.cbd import CBDCaseResponse, CBDStartResponse
from services.clinical import assessment_session_service
from services.clinical.cbd_workflow_service import CBDWorkflowService
from services.clinical.errors import AssessmentVersionConflictError, InvalidAssessmentStateError, MedicalRecordNotFoundError

async def build_case(session: ClinicalAssessmentSession) -> CBDCaseResponse:
    record = await ClinicalMedicalRecord.get(session.medical_record_id)
    if record is None:
        raise MedicalRecordNotFoundError("Medical record not found")
    if record.version != session.medical_record_version:
        raise AssessmentVersionConflictError("Pinned medical record version does not match")
    return CBDCaseResponse(
        patient_info=record.patient_info,
        hpi=record.hpi,
        clinical_examination=record.clinical_examination.model_dump(),
    )

async def get_case(*, session_id: str, learner_id: str) -> CBDStartResponse:
    session = await assessment_session_service.get_session(session_id)
    await CBDWorkflowService().get_allowed_actions(
        session_id=session_id, actor_id=learner_id, actor_type="LEARNER",
    )
    if (session.status != SessionStatus.IN_PROGRESS
        or session.phase != AssessmentPhase.CASE_PRESENTATION
        or session.step not in {"AWAITING_PRESENTATION", "PRESENTATION_SUBMITTED"}):
        raise InvalidAssessmentStateError("CBD case is not open")
    return CBDStartResponse(session=session, case=await build_case(session))
