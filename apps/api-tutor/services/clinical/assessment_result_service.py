from datetime import datetime, timezone
from core.kafka import kafka_producer
from beanie import PydanticObjectId
from pymongo import ReturnDocument
from core.objectid import parse_object_id
from models.clinical.assessment_result import AssessmentRevision, AssessmentFeedback, ClinicalAssessmentResult, LearnerFeedback, LearnerSelfAssessment
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.assessment_rubric import ClinicalAssessmentRubric
from models.clinical.enums import CriterionLevelStatus, ResultStatus
from schemas.clinical.assessment_result import LearnerSelfAssessmentRequest
from services.clinical.errors import AssessmentResultNotFoundError, AssessmentValidationError, AssessmentVersionConflictError
from services.clinical.evaluation_service import EvaluationResult

def utc_now() -> datetime:
    return datetime.now(timezone.utc)

def require_object_id(value: str) -> PydanticObjectId:
    object_id = parse_object_id(value)
    if object_id is None:
        raise AssessmentValidationError("Invalid ObjectId")
    return object_id

async def get_or_create_result(
    session: ClinicalAssessmentSession,
) -> ClinicalAssessmentResult:
    existing = await ClinicalAssessmentResult.find_one(
        ClinicalAssessmentResult.session_id == session.id
    )

    if existing is not None:
        return existing
    now = utc_now()

    result = ClinicalAssessmentResult(
        session_id=session.id,
        learner_id=session.learner_id,
        assessment_type=session.assessment_type,
        medical_record_id=session.medical_record_id,
        medical_record_version=session.medical_record_version,
        case_cbd_config_ref=(session.case_cbd_config_ref.model_copy(deep=True)
                             if session.case_cbd_config_ref else None),
        case_minicex_config_ref=(session.case_minicex_config_ref.model_copy(deep=True)
                                 if session.case_minicex_config_ref else None),
        rubric_id=session.rubric_id,
        rubric_version=session.rubric_version,
        topic_codes=list(session.topic_codes),
        created_at=now,
        updated_at=now,
    )

    await result.insert()
    return result

async def get_result(result_id: PydanticObjectId) -> ClinicalAssessmentResult:
    result = await ClinicalAssessmentResult.get(result_id)
    if result is None:
        raise AssessmentResultNotFoundError(f"Assessment result {result_id} not found")
    return result

async def get_result_by_session_id(session_id: str) -> ClinicalAssessmentResult:
    parsed_session_id = require_object_id(session_id)
    result = await ClinicalAssessmentResult.find_one(
        ClinicalAssessmentResult.session_id == parsed_session_id
    )
    if result is None:
        raise AssessmentResultNotFoundError("Assessment result not found")
    return result

async def replace_action_plan(
    *, result_id: PydanticObjectId, expected_version: int, action_plan: str,
) -> ClinicalAssessmentResult:
    normalized = action_plan.strip()
    if not normalized:
        raise AssessmentValidationError("Action plan must not be empty")
    return await _atomic_update(
        result_id=result_id,
        expected_version=expected_version,
        required_statuses=[ResultStatus.DRAFT],
        fields={"action_plan": normalized},
    )

async def save_self_assessment(
    *,
    result_id: PydanticObjectId,
    request: LearnerSelfAssessmentRequest,
) -> ClinicalAssessmentResult:
    values = LearnerSelfAssessment(
        performed_well=request.performed_well,
        needs_improvement=request.needs_improvement,
        submitted_at=utc_now(),
    )

    return await _atomic_update(
        result_id=result_id,
        expected_version=request.expected_version,
        required_statuses=[ResultStatus.DRAFT],
        fields={
            "learner_self_assessment": values.model_dump(),
        },
    )

async def save_feedback_and_action_plan(
    *,
    result_id: PydanticObjectId,
    expected_version: int,
    feedback: AssessmentFeedback,
    action_plan: str,
) -> ClinicalAssessmentResult:
    normalized_action_plan = action_plan.strip()
    if not normalized_action_plan:
        raise AssessmentValidationError("Action plan must not be empty")

    return await _atomic_update(
        result_id=result_id,
        expected_version=expected_version,
        required_statuses=[ResultStatus.DRAFT],
        fields={
            "feedback": feedback.model_dump(),
            "action_plan": normalized_action_plan,
        },
    )

async def save_timed_out_submission(
    *, session: ClinicalAssessmentSession, key: str, values: dict[str, str],
) -> ClinicalAssessmentResult:
    result = await get_or_create_result(session)
    if key == "self_assessment":
        if result.learner_self_assessment is not None:
            return result
        fields = {"learner_self_assessment": LearnerSelfAssessment(
            **values, submitted_at=session.phase_expires_at,
        ).model_dump()}
    else:
        raise AssessmentValidationError("Unsupported timed out submission")
    return await _atomic_update(
        result_id=result.id, expected_version=result.version,
        required_statuses=[ResultStatus.DRAFT], fields=fields,
    )

async def _atomic_update(
    *,
    result_id: PydanticObjectId,
    expected_version: int,
    fields: dict,
    required_statuses: list[ResultStatus] | None = None,
) -> ClinicalAssessmentResult:
    query: dict = {
        "_id": result_id,
        "version": expected_version,
    }
    if required_statuses:
        query["status"] = {
            "$in": [status.value for status in required_statuses]
        }

    updated = await (
        ClinicalAssessmentResult
        .get_motor_collection()
        .find_one_and_update(
            query,
            {
                "$set": {
                    **fields,
                    "updated_at": utc_now(),
                },
                "$inc": {"version": 1},
            },
            return_document=ReturnDocument.AFTER,
        )
    )

    if updated is None:
        raise AssessmentVersionConflictError(
            "Assessment result version has changed"
        )

    return ClinicalAssessmentResult.model_validate(updated)


async def save_evaluation_result(*, result_id, expected_version, evaluation: EvaluationResult):
    return await _atomic_update(
        result_id=result_id, expected_version=expected_version,
        required_statuses=[ResultStatus.DRAFT],
        fields={"criterion_levels": [item.model_dump() for item in evaluation.criterion_levels],
                "observation_scores": [item.model_dump() for item in evaluation.observation_scores]},
    )


async def finalize_action_plan(result):
    if result.status == ResultStatus.FINALIZED:
        return result
    updated = await _atomic_update(
        result_id=result.id, expected_version=result.version,
        required_statuses=[ResultStatus.DRAFT],
        fields={"status": ResultStatus.FINALIZED.value, "finalized_at": utc_now()},
    )
    if updated:
        await kafka_producer.send_event(
            "hmu.exam.osce.evaluated",
            {
                "result_id": str(updated.id),
                "session_id": str(updated.session_id),
                "status": "FINALIZED",
            },
        )
    return updated


async def save_learnerfeedback(result, request):
    comment = request.comment.strip()
    if not comment:
        raise AssessmentValidationError("Comment must not be empty")
    return await _atomic_update(
        result_id=result.id, expected_version=request.expected_version,
        required_statuses=[ResultStatus.FINALIZED],
        fields={"learnerfeedback": LearnerFeedback(comment=comment, time=utc_now()).model_dump()},
    )


async def reevaluation(result, request, reviewer_id):
    rubric = await ClinicalAssessmentRubric.get(result.rubric_id)
    if rubric is None or rubric.version != result.rubric_version:
        raise AssessmentValidationError("Pinned rubric not found")
    if result.case_minicex_config_ref:
        from services.clinical.case_minicex_config_service import load_pinned
        config = await load_pinned(result.case_minicex_config_ref)
    elif result.case_cbd_config_ref:
        from services.clinical.case_cbd_config_service import load_pinned
        config = await load_pinned(result.case_cbd_config_ref)
    else:
        raise AssessmentValidationError("Assessment requires a pinned case config")
    definitions = {item.criterion_code: item for item in config.criterias}
    criteria = {item.criterion_code: item.model_copy(deep=True) for item in result.criterion_levels}
    if len({item.criterion_code for item in request.criteria}) != len(request.criteria):
        raise AssessmentValidationError("Duplicate criterion")
    revisions = list(result.revisions)
    for update in request.criteria:
        criterion = criteria.get(update.criterion_code)
        definition = definitions.get(update.criterion_code)
        if (criterion is None or definition is None
                or update.level not in {item.level for item in definition.levels}):
            raise AssessmentValidationError("Invalid criterion or level")
        detail = (update.detail or "").strip() or None
        revisions.append(AssessmentRevision(
            reviewer_id=reviewer_id, criterion_code=update.criterion_code,
            previous_level=criterion.level, previous_comment=criterion.comment,
            level=update.level, detail=detail,
        ))
        criterion.level = update.level
        criterion.status = CriterionLevelStatus.ASSESSED
        if detail is not None:
            criterion.comment = detail
    updated = await _atomic_update(
        result_id=result.id, expected_version=request.expected_version,
        required_statuses=[ResultStatus.FINALIZED],
        fields={"criterion_levels": [item.model_dump() for item in criteria.values()],
                "revisions": [item.model_dump() for item in revisions],
                "learning_profile_updated_at": None},
    )
    from services.learning.evidence_sync_service import try_update
    await try_update("clinical_assessment", updated)
    return updated
