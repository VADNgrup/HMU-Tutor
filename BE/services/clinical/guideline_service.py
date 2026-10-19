from datetime import datetime, timezone
import re
from pymongo.errors import DuplicateKeyError
from models.clinical.guideline import ClinicalGuideline
from models.clinical.medical_record import ClinicalMedicalRecord
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.assessment_result import ClinicalAssessmentResult
from schemas.clinical.guideline import GuidelineCreateRequest, GuidelineReplaceRequest, GuidelineStatus
from services.clinical.assessment_session_service import require_object_id
from services.clinical.errors import AssessmentNotFoundError, AssessmentVersionConflictError

async def create(request: GuidelineCreateRequest, created_by: str) -> ClinicalGuideline:
    document = ClinicalGuideline(**request.model_dump(), created_by=require_object_id(created_by))
    try:
        await document.insert()
    except DuplicateKeyError as error:
        raise AssessmentVersionConflictError("Guideline code/revision already exists") from error
    return document

async def list(*, q: str | None = None, specialty: str | None = None,
               status: GuidelineStatus | None = None, offset: int = 0, limit: int = 20):
    query = {}
    if q:
        query["$or"] = [
            {field: {"$regex": re.escape(q), "$options": "i"}}
            for field in ("code", "title")
        ]
    if specialty is not None:
        query["specialty"] = specialty
    if status is not None:
        query["status"] = status
    total = await ClinicalGuideline.find(query).count()
    items = await ClinicalGuideline.find(query).sort(
        [("created_at", -1), ("_id", -1)]
    ).skip(offset).limit(limit).to_list()
    return items, total

async def get_by_id(document_id: str) -> ClinicalGuideline:
    document = await ClinicalGuideline.get(require_object_id(document_id))
    if document is None:
        raise AssessmentNotFoundError("Guideline not found")
    return document


async def copy_revision(document_id: str, created_by: str) -> ClinicalGuideline:
    source = await get_by_id(document_id)
    latest = await ClinicalGuideline.find({"code": source.code}).sort(
        [("revision", -1)]
    ).first_or_none()
    request = GuidelineCreateRequest.model_validate({
        **source.model_dump(),
        "revision": max(source.revision, latest.revision if latest else 0) + 1,
    })
    return await create(request, created_by)

async def _require_editable(document: ClinicalGuideline) -> None:
    if document.status != "DRAFT" or document.approved_at is not None:
        raise AssessmentVersionConflictError("Create a new revision to change an approved guideline")
    for model in (ClinicalMedicalRecord, ClinicalAssessmentSession, ClinicalAssessmentResult):
        if await model.find_one({"guideline_refs.guideline_id": document.id}):
            raise AssessmentVersionConflictError("Guideline is already referenced")

async def replace(document_id: str, request: GuidelineReplaceRequest) -> ClinicalGuideline:
    document = await get_by_id(document_id)
    await _require_editable(document)
    await document.set({**request.model_dump(), "updated_at": datetime.now(timezone.utc)})
    return document

async def set_status(document_id: str, status: GuidelineStatus, actor_id: str) -> ClinicalGuideline:
    document = await get_by_id(document_id)
    if status == "DRAFT" and (document.status != "DRAFT" or document.approved_at is not None):
        raise AssessmentVersionConflictError("An approved or archived revision cannot return to draft")
    now = datetime.now(timezone.utc)
    values = {"status": status, "updated_at": now}
    if status == "PUBLISHED" and document.approved_at is None:
        values.update(approved_by=require_object_id(actor_id), approved_at=now)
    await document.set(values)
    return document

async def delete(document_id: str) -> None:
    document = await get_by_id(document_id)
    await _require_editable(document)
    await document.delete()
