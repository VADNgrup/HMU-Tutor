from datetime import datetime, timezone
from uuid import uuid4
from beanie import PydanticObjectId
from pymongo import ReturnDocument
from core.objectid import parse_object_id
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import AssessmentPhase, AssessmentType, SessionStatus, PhaseOutcome
from models.clinical.medical_record import ClinicalMedicalRecord
from services.clinical.assessment_timing_service import state_deadline, timer_key
from schemas.clinical.assessment_session import CASessionCreateRequest
from services.clinical.errors import (
    AssessmentNotFoundError,
    AssessmentValidationError,
    AssessmentVersionConflictError,
    MedicalRecordNotFoundError,
)

def utc_now() -> datetime:
    return datetime.now(timezone.utc)

def require_object_id(value: str) -> PydanticObjectId:
    object_id = parse_object_id(value)
    if object_id is None:
        raise AssessmentValidationError("Invalid ObjectId")
    return object_id

async def create_session(
    *,
    request: CASessionCreateRequest,
    created_by: str,
) -> ClinicalAssessmentSession:
    learner_id = require_object_id(request.learner_id)
    class_id = (
        require_object_id(request.class_id)
        if request.class_id
        else None
    )
    config = None
    if request.assessment_type == AssessmentType.MINI_CEX:
        from services.clinical.case_minicex_config_service import get_by_id
        config = await get_by_id(request.case_minicex_config_id)
        if config.status != "PUBLISHED":
            raise AssessmentValidationError("Mini-CEX requires a published case config")
        if request.medical_record_id and require_object_id(request.medical_record_id) != config.medical_record_id:
            raise AssessmentValidationError("Requested case does not match config")
    if request.assessment_type == AssessmentType.CBD:
        from services.clinical.case_cbd_config_service import get_by_id
        config = await get_by_id(request.case_cbd_config_id)
        if config.status != "PUBLISHED":
            raise AssessmentValidationError("CBD requires a published config")
        
        if request.medical_record_id and require_object_id(request.medical_record_id) != config.medical_record_id:
            raise AssessmentValidationError("Requested case does not match config")
    medical_record_id = config.medical_record_id if config else require_object_id(request.medical_record_id)
    created_by_id = require_object_id(created_by)

    medical_record = await ClinicalMedicalRecord.get(medical_record_id)
    if medical_record is None or not medical_record.is_active:
        raise MedicalRecordNotFoundError("Active medical record not found")

    if config:
        newer = await type(config).find_one({
            "code": config.code, "version": {"$gt": config.version},
            "status": "PUBLISHED",
        })
        if newer is not None:
            raise AssessmentVersionConflictError(
                "A newer published config is available; reload the case list"
            )
        if request.assessment_type == AssessmentType.CBD:
            from services.clinical.case_cbd_config_service import validate_config
        else:
            from services.clinical.case_minicex_config_service import validate_config
        await validate_config(config)
    from models.clinical.case_cbd_config import CaseCBDConfigRef
    from models.clinical.case_minicex_config import CaseMiniCEXConfigRef
    from services.web_setting_service import get_setting

    timing_policy = config.timing.model_copy(deep=True) if config else None
    if timing_policy is not None:
        if request.assessment_type == AssessmentType.MINI_CEX:
            minicex_cfg = await get_setting("minicex-default-config")
            if minicex_cfg.get("time_limit_seconds"):
                timing_policy.time_limit_seconds = minicex_cfg["time_limit_seconds"]
            if minicex_cfg.get("warning_seconds"):
                timing_policy.warning_seconds = minicex_cfg["warning_seconds"]
        elif request.assessment_type == AssessmentType.CBD:
            cbd_cfg = await get_setting("cbd-default-config")
            if cbd_cfg.get("total_time_limit_seconds"):
                timing_policy.total_time_limit_seconds = cbd_cfg["total_time_limit_seconds"]
            if cbd_cfg.get("warning_seconds"):
                timing_policy.warning_seconds = cbd_cfg["warning_seconds"]

    session = ClinicalAssessmentSession(
        code=(
            f"{request.assessment_type.value}-"
            f"{uuid4().hex[:12].upper()}"
        ),
        assessment_type=request.assessment_type,
        learner_id=learner_id,
        class_id=class_id,
        medical_record_id=medical_record.id,
        medical_record_version=medical_record.version,
        timing_policy=timing_policy,
        case_minicex_config_ref=(CaseMiniCEXConfigRef(config_id=config.id, version=config.version)
                                 if config and request.assessment_type == AssessmentType.MINI_CEX else None),
        case_cbd_config_ref=(CaseCBDConfigRef(config_id=config.id, version=config.version)
                             if config and request.assessment_type == AssessmentType.CBD else None),
        status=SessionStatus.DRAFT,
        phase=AssessmentPhase.PREPARATION,
        step="READY",
        created_by=created_by_id,
    )
    for document in [d for d in (medical_record, config) if d is not None]:
        claimed = await document.get_motor_collection().update_one(
            {
                "_id": document.id,
                **({"status": "PUBLISHED"} if document is config else {"is_active": True}),
                "$or": [
                    {"bank_revision": document.bank_revision},
                    *([{"bank_revision": {"$exists": False}}] if document.bank_revision == 0 else []),
                ],
            },
            {"$set": {"is_used": True}, "$inc": {"bank_revision": 1}},
        )
        if claimed.matched_count == 0:
            raise AssessmentVersionConflictError("Case or config changed while creating session")
    await session.insert()
    return session

async def get_session(session_id: str) -> ClinicalAssessmentSession:
    object_id = require_object_id(session_id)
    session = await ClinicalAssessmentSession.get(object_id)

    if session is None:
        raise AssessmentNotFoundError("Assessment session not found")

    return session


async def reserve_transition(
    *,
    session_id: str,
    expected_version: int,
    expected_status: SessionStatus,
    expected_phase: AssessmentPhase,
    expected_step: str,
    processing_step: str,
    timed_out: bool = False,
    expected_draft_revision: int | None = None,
    presentation_content: str | None = None,
    presentation_values: dict[str, str] | None = None,
) -> ClinicalAssessmentSession:

    object_id = require_object_id(session_id)
    now = utc_now()
    deadline_guard = ({"phase_expires_at": {"$ne": None, "$lte": now}} if timed_out 
                      else {"$or": [{"phase_expires_at": None}, {"phase_expires_at": {"$gt": now}}]})
    fields: dict = {"step": processing_step, "updated_at": now}
    if presentation_content is not None:
        fields["drafts.case_presentation"] = {"content": presentation_content}
    if presentation_values is not None:
        fields["drafts.case_presentation"] = presentation_values

    updated = await (
        ClinicalAssessmentSession
        .get_motor_collection()
        .find_one_and_update(
            {
                "_id": object_id,
                "version": expected_version,
                "status": expected_status.value,
                "phase": expected_phase.value,
                "step": expected_step,
                **deadline_guard,
                **({"draft_revision": expected_draft_revision} if expected_draft_revision is not None else {}),
            },
            {
                "$set": fields,
                "$inc": {"version": 1},
            },
            return_document=ReturnDocument.AFTER,
        )
    )

    if updated is None:
        raise AssessmentVersionConflictError("Session state or version has changed")

    return ClinicalAssessmentSession.model_validate(updated)

async def complete_transition(
    *,
    session_id: str,
    expected_version: int,
    processing_step: str,
    target_phase: AssessmentPhase,
    target_step: str,
    target_status: SessionStatus,
    mark_started: bool = False,
    current_question_index: int | None = None,
    current_question_code: str | None = None,
    clear_draft_key: str | None = None,
    timed_out: bool = False,
) -> ClinicalAssessmentSession:
    object_id = require_object_id(session_id)
    now = utc_now()
    session = await get_session(session_id)

    set_values: dict = {
        "phase": target_phase.value,
        "step": target_step,
        "updated_at": now,
        "phase_outcomes": {phase.value: outcome.value for phase, outcome in session.phase_outcomes.items()},
    }

    timed_phases = {
        AssessmentPhase.CLINICAL_ENCOUNTER, AssessmentPhase.CASE_DISCUSSION,
        AssessmentPhase.CASE_PRESENTATION, AssessmentPhase.SELF_ASSESSMENT,
    }
    if session.phase != target_phase and session.phase in timed_phases:
        outcomes = {phase.value: outcome.value for phase, outcome in session.phase_outcomes.items()}
        outcomes[session.phase.value] = PhaseOutcome.TIMED_OUT.value if timed_out else PhaseOutcome.SUBMITTED.value
        set_values["phase_outcomes"] = outcomes

    if current_question_index is not None:
        set_values["current_question_index"] = current_question_index
    if current_question_code is not None:
        set_values["current_question_code"] = current_question_code
    if clear_draft_key is not None:
        set_values[f"drafts.{clear_draft_key}"] = {}
    set_values["status"] = target_status.value
    if session.phase != target_phase or timer_key(session.assessment_type, target_phase, target_step) is None:
        set_values["phase_expires_at"] = state_deadline(session, target_phase, target_step, now)

    if target_status == SessionStatus.IN_PROGRESS and mark_started:
        set_values["started_at"] = now

    if target_status == SessionStatus.COMPLETED:
        set_values["completed_at"] = now

    updated = await (
        ClinicalAssessmentSession
        .get_motor_collection()
        .find_one_and_update(
            {
                "_id": object_id,
                "version": expected_version,
                "step": processing_step,
            },
            {
                "$set": set_values,
                "$inc": {"version": 1, **({"draft_revision": 1} if clear_draft_key is not None else {})},
            },
            return_document=ReturnDocument.AFTER,
        )
    )

    if updated is None:
        raise AssessmentVersionConflictError("Reserved session was modified before completion")

    completed = ClinicalAssessmentSession.model_validate(updated)
    if completed.status in (SessionStatus.AWAITING_REVIEW, SessionStatus.COMPLETED):
        from services.learning.evidence_sync_service import try_update
        await try_update("clinical_session", completed)
    return completed


async def restore_transition(
    *,
    session_id: str,
    expected_version: int,
    processing_step: str,
    source_phase: AssessmentPhase,
    source_step: str,
) -> ClinicalAssessmentSession | None:

    object_id = require_object_id(session_id)

    restored = await (
        ClinicalAssessmentSession
        .get_motor_collection()
        .find_one_and_update(
            {
                "_id": object_id,
                "version": expected_version,
                "step": processing_step,
            },
            {
                "$set": {
                    "phase": source_phase.value,
                    "step": source_step,
                    "updated_at": utc_now(),
                },
                "$inc": {"version": 1},
            },
            return_document=ReturnDocument.AFTER,
        )
    )

    if restored is None:
        return None

    return ClinicalAssessmentSession.model_validate(restored)
