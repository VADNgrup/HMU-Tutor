from datetime import datetime, timedelta, timezone
from pymongo import ReturnDocument
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import AssessmentPhase, SessionStatus
from models.clinical.medical_record import MiniCEXTimingPolicy
from schemas.clinical.mini_cex import MiniCEXDraftRequest, MiniCEXDraftResponse
from services.clinical.errors import AssessmentVersionConflictError

PHASE_TIMERS = {
    AssessmentPhase.CLINICAL_ENCOUNTER: "clinical_encounter",
    AssessmentPhase.CASE_PRESENTATION: "case_presentation",
    AssessmentPhase.SELF_ASSESSMENT: "self_assessment",
    AssessmentPhase.DOCUMENTATION: "reflection",
}
READY_STEPS = {
    "clinical_encounter": "PATIENT_INTERVIEW",
    "case_presentation": "AWAITING_PRESENTATION",
    "self_assessment": "AWAITING_SUBMISSION",
    "reflection": "AWAITING_REFLECTION",
}

def utc_now() -> datetime:
    return datetime.now(timezone.utc)

def is_expired(session: ClinicalAssessmentSession) -> bool:
    deadline = getattr(session, "phase_expires_at", None)
    if deadline is None:
        return False
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=timezone.utc)
    return deadline <= utc_now()

def phase_deadline(policy: MiniCEXTimingPolicy, phase: AssessmentPhase, now: datetime) -> datetime | None:
    key = PHASE_TIMERS.get(phase)
    return now + timedelta(seconds=getattr(policy, f"{key}_seconds")) if key else None

async def save_draft(session: ClinicalAssessmentSession, request: MiniCEXDraftRequest) -> MiniCEXDraftResponse:
    now = utc_now()
    phase = next(phase for phase, key in PHASE_TIMERS.items() if key == request.key)
    updated = await ClinicalAssessmentSession.get_motor_collection().find_one_and_update(
        {"_id": session.id, "assessment_type": "MINI_CEX", "status": SessionStatus.IN_PROGRESS.value,
         "phase": phase.value, "step": READY_STEPS[request.key], "phase_expires_at": {"$gt": now},
         "draft_revision": request.expected_revision},
        {"$set": {f"drafts.{request.key}": request.values}, "$inc": {"draft_revision": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise AssessmentVersionConflictError("Draft changed, phase is processing, or time limit reached")
    return MiniCEXDraftResponse(revision=updated["draft_revision"], saved_at=now)
