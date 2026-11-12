from datetime import datetime, timezone
import re
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from pydantic import ValidationError
from models.learning_irt import ContentStatus
from models import ClinicalAssessmentRubric, ClinicalAssessmentSession, AssessmentType
from schemas.clinical.assessment_rubric import CARubricCreateRequest, CARubricReplaceRequest
from services.clinical.assessment_session_service import require_object_id
from services.clinical.errors import AssessmentRubricNotFoundError, AssessmentValidationError, AssessmentVersionConflictError

async def create(request: CARubricCreateRequest, created_by: str) -> ClinicalAssessmentRubric:
    document = ClinicalAssessmentRubric(
        **request.model_dump(),
        created_by=require_object_id(created_by),
    )
    try:
        await document.insert()
    except DuplicateKeyError as error:
        raise AssessmentVersionConflictError("Code/version already exists") from error
    return document

async def list(
    *,
    q: str | None = None,
    assessment_type: AssessmentType | None = None,
    is_active: bool | None = None,
    status: ContentStatus | None = None,
    offset: int = 0,
    limit: int = 20,
) -> tuple[list[ClinicalAssessmentRubric], int]:
    query = {}
    if q:
        query["$or"] = [
            {field: {"$regex": re.escape(q), "$options": "i"}}
            for field in ("code", "name")
        ]
    if assessment_type is not None:
        query["assessment_type"] = assessment_type.value
    if is_active is not None:
        query["is_active"] = is_active
    if status is not None:
        query["status"] = status
    total = await ClinicalAssessmentRubric.find(query).count()
    items = await ClinicalAssessmentRubric.find(query).sort(
        [("created_at", -1), ("_id", -1)]
    ).skip(offset).limit(limit).to_list()
    return items, total

async def get_by_id(document_id: str) -> ClinicalAssessmentRubric:
    document = await ClinicalAssessmentRubric.get(require_object_id(document_id))
    if document is None:
        raise AssessmentRubricNotFoundError("assessment rubric not found")
    return document

async def _require_unused(document: ClinicalAssessmentRubric) -> None:
    if document.is_used or await ClinicalAssessmentSession.find_one(
        {"rubric_id": document.id}
    ):
        raise AssessmentVersionConflictError("Document has been used by an assessment session")

def _revision_filter(document: ClinicalAssessmentRubric) -> dict:
    return {
        "_id": document.id,
        "$or": [
            {"bank_revision": document.bank_revision},
            *([{"bank_revision": {"$exists": False}}] if document.bank_revision == 0 else []),
        ],
    }

async def replace(document_id: str, request: CARubricReplaceRequest) -> ClinicalAssessmentRubric:
    document = await get_by_id(document_id)
    if document.status != "DRAFT":
        raise AssessmentVersionConflictError("Only DRAFT rubrics can be edited; copy a new version")
    await _require_unused(document)
    query = {**_revision_filter(document), "is_used": {"$ne": True}, "status": "DRAFT"}
    values = request.model_dump()
    values["updated_at"] = datetime.now(timezone.utc)
    updated = await ClinicalAssessmentRubric.get_motor_collection().find_one_and_update(
        query,
        {"$set": values, "$inc": {"bank_revision": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise AssessmentVersionConflictError("Document changed or was reserved by a session")
    return ClinicalAssessmentRubric.model_validate(updated)

async def set_active(document_id: str, is_active: bool) -> ClinicalAssessmentRubric:
    document = await get_by_id(document_id)
    if is_active:
        try:
            CARubricReplaceRequest.model_validate({
                **document.model_dump(mode="json"),
                "is_active": True,
            })
        except ValidationError as error:
            raise AssessmentValidationError(str(error)) from error
    updated = await ClinicalAssessmentRubric.get_motor_collection().find_one_and_update(
        _revision_filter(document),
        {"$set": {"is_active": is_active, "updated_at": datetime.now(timezone.utc)},
         "$inc": {"bank_revision": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise AssessmentVersionConflictError("Document changed; retry with the latest version")
    return ClinicalAssessmentRubric.model_validate(updated)

async def delete(document_id: str) -> None:
    document = await get_by_id(document_id)
    if document.status != "DRAFT":
        raise AssessmentVersionConflictError("Only DRAFT rubrics can be deleted")
    await _require_unused(document)
    deleted = await ClinicalAssessmentRubric.get_motor_collection().delete_one(
        {**_revision_filter(document), "is_used": {"$ne": True}, "status": "DRAFT"}
    )
    if deleted.deleted_count == 0:
        raise AssessmentVersionConflictError("Document changed or was reserved by a session")

async def validate_competency_refs(criteria) -> None:
    from models.training.competency_framework import TrainingCompetencyFramework
    frameworks = {}
    for criterion in criteria:
        seen = set()
        for ref in criterion.competency_refs or []:
            key = (ref.framework_id, ref.framework_version, ref.competency_code)
            if key in seen:
                raise AssessmentValidationError("Duplicate competency reference within criterion")
            seen.add(key)
            if ref.framework_id not in frameworks:
                frameworks[ref.framework_id] = await TrainingCompetencyFramework.get(ref.framework_id)
            framework = frameworks[ref.framework_id]
            if framework is None or framework.version != ref.framework_version:
                raise AssessmentValidationError("Competency framework ID/version does not match")
            codes = {item.code for domain in framework.domain_competencies for item in domain.competencies}
            if ref.competency_code not in codes:
                raise AssessmentValidationError(f"Unknown competency code: {ref.competency_code}")
