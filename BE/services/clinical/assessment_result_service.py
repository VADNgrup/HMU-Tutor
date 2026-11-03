from datetime import datetime, timezone
from beanie import PydanticObjectId
from pymongo import ReturnDocument
from core.objectid import parse_object_id
from models.clinical.assessment_result import AssessmentFeedback, ClinicalAssessmentResult, LearnerReflection, LearnerSelfAssessment, TeacherReview
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import CriterionScoreStatus, ResultStatus
from schemas.clinical.assessment_result import LearnerReflectionRequest, LearnerSelfAssessmentRequest
from services.clinical.errors import AssessmentResultNotFoundError, AssessmentValidationError, AssessmentVersionConflictError
from services.clinical.scoring_service import ScoringResult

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
        assessor_id=session.assessor_id,
        assessment_type=session.assessment_type,
        medical_record_id=session.medical_record_id,
        medical_record_version=session.medical_record_version,
        guideline_refs=[ref.model_copy(deep=True) for ref in session.guideline_refs],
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

async def save_scoring_result(
    *,
    result_id: PydanticObjectId,
    expected_version: int,
    scoring: ScoringResult,
) -> ClinicalAssessmentResult:
    return await _atomic_update(
        result_id=result_id,
        expected_version=expected_version,
        required_statuses=[ResultStatus.DRAFT],
        fields={
            "criterion_scores": [
                {**item.model_dump(mode="python"), "interaction_ids": list(item.interaction_ids)}
                for item in scoring.criterion_scores
            ],
            "final_score": scoring.final_score,
        },
    )

async def save_self_assessment(
    *,
    result_id: PydanticObjectId,
    request: LearnerSelfAssessmentRequest,
) -> ClinicalAssessmentResult:
    values = LearnerSelfAssessment(
        performed_well=request.performed_well,
        needs_improvement=request.needs_improvement,
        missed_points=request.missed_points,
        would_change=request.would_change,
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

async def save_reflection(
    *,
    result_id: PydanticObjectId,
    request: LearnerReflectionRequest,
) -> ClinicalAssessmentResult:
    reflection = LearnerReflection(
        lessons_learned=request.lessons_learned,
        performed_well=request.performed_well,
        needs_improvement=request.needs_improvement,
        submitted_at=utc_now(),
    )

    return await _atomic_update(
        result_id=result_id,
        expected_version=request.expected_version,
        required_statuses=[ResultStatus.DRAFT],
        fields={
            "learner_reflection": reflection.model_dump(),
            "status": ResultStatus.AWAITING_REVIEW.value,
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
    elif key == "reflection":
        if result.learner_reflection is not None:
            return result
        fields = {"learner_reflection": LearnerReflection(
            **values, submitted_at=session.phase_expires_at,
        ).model_dump(), "status": ResultStatus.AWAITING_REVIEW.value}
    else:
        raise AssessmentValidationError("Unsupported timed out submission")
    return await _atomic_update(
        result_id=result.id, expected_version=result.version,
        required_statuses=[ResultStatus.DRAFT], fields=fields,
    )

async def finalize_teacher_review(
    *,
    result_id: PydanticObjectId,
    reviewer_id: PydanticObjectId,
    comment: str | None,
    expected_version: int,
    criterion_topic_codes: dict[str, list[str]] | None = None,
) -> ClinicalAssessmentResult:
    now = utc_now()

    review = TeacherReview(
        reviewer_id=reviewer_id,
        comment=comment,
        reviewed_at=now,
    )

    fields = {
        "teacher_review": review.model_dump(),
        "status": ResultStatus.FINALIZED.value,
        "finalized_at": now,
    }
    if criterion_topic_codes:
        result = await ClinicalAssessmentResult.get(result_id)
        if result is None:
            raise AssessmentResultNotFoundError("Assessment result not found")
        from services.training.topic_graph_service import TopicGraphService
        graph = await TopicGraphService().load()
        criteria = {item.criterion_code: item for item in result.criterion_scores}
        for code, topics in criterion_topic_codes.items():
            criterion = criteria.get(code)
            if (criterion is None or not set(topics) <= set(result.topic_codes)
                    or len(topics) != len(set(topics))
                    or (topics and (criterion.status != CriterionScoreStatus.ASSESSED
                                    or criterion.is_global or not criterion.interaction_ids
                                    or criterion.score is None))):
                raise AssessmentValidationError("Invalid criterion topic mapping or missing cited evidence")
            for topic_code in topics:
                topic = graph.topics.get(topic_code)
                if topic is None:
                    raise AssessmentValidationError("Unknown criterion topic")
                declared = {(ref.framework_id, ref.framework_version, ref.competency_code) for ref in topic.competency_refs}
                if declared and any((ref.framework_id, ref.framework_version, ref.competency_code) not in declared
                                    for ref in criterion.competency_refs):
                    raise AssessmentValidationError("Criterion competency is not linked to topic")
            criterion.topic_codes = topics
        fields["criterion_scores"] = [item.model_dump() for item in result.criterion_scores]
        fields["learning_profile_updated_at"] = None
    return await _atomic_update(
        result_id=result_id,
        expected_version=expected_version,
        required_statuses=[ResultStatus.AWAITING_REVIEW],
        fields=fields,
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
