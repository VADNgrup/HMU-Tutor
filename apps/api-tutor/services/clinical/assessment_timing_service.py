from datetime import datetime, timedelta, timezone
from pymongo import ReturnDocument
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import AssessmentPhase, AssessmentType, SessionStatus
from schemas.clinical.assessment_timing import AssessmentDraftRequest, AssessmentDraftResponse
from services.clinical.errors import AssessmentValidationError, AssessmentVersionConflictError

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
TIMED_STATES = {
    AssessmentType.MINI_CEX: {
        (phase, READY_STEPS[key]): key for phase, key in PHASE_TIMERS.items()
    },
    AssessmentType.CBD: {
        (AssessmentPhase.CASE_PRESENTATION, "AWAITING_PRESENTATION"): "case_presentation",
    },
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

def timer_key(assessment_type: AssessmentType, phase: AssessmentPhase, step: str | None) -> str | None:
    return TIMED_STATES.get(assessment_type, {}).get((phase, step))

def state_deadline(
    session: ClinicalAssessmentSession, phase: AssessmentPhase, step: str, now: datetime,
) -> datetime | None:
    key = timer_key(session.assessment_type, phase, step)
    if key is None or session.timing_policy is None:
        return None
    return now + timedelta(seconds=getattr(session.timing_policy, f"{key}_seconds"))

async def save_draft(
    session: ClinicalAssessmentSession, request: AssessmentDraftRequest,
) -> AssessmentDraftResponse:
    phase = next(phase for phase, key in PHASE_TIMERS.items() if key == request.key)
    step = READY_STEPS[request.key]
    if timer_key(session.assessment_type, phase, step) != request.key:
        raise AssessmentValidationError("Draft is not supported for this assessment")
    now = utc_now()
    updated = await ClinicalAssessmentSession.get_motor_collection().find_one_and_update(
        {"_id": session.id, "assessment_type": session.assessment_type.value,
         "status": SessionStatus.IN_PROGRESS.value, "phase": phase.value, "step": step,
         "$or": [{"phase_expires_at": None}, {"phase_expires_at": {"$gt": now}}],
         "draft_revision": request.expected_revision},
        {"$set": {f"drafts.{request.key}": request.values, "updated_at": now},
         "$inc": {"draft_revision": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise AssessmentVersionConflictError("Draft changed, phase is processing, or time limit reached")
    return AssessmentDraftResponse(revision=updated["draft_revision"], saved_at=now)
