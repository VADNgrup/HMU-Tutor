from datetime import datetime, timezone
import re
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from pydantic import ValidationError
from models import ClinicalMedicalRecord, ClinicalAssessmentSession
from models.specialty import Specialty
from schemas.clinical.medical_record import MRCreateRequest, MRReplaceRequest
from services.clinical.assessment_session_service import require_object_id
from services.clinical.errors import MedicalRecordNotFoundError, AssessmentValidationError, AssessmentVersionConflictError

async def medical_record_ids(specialty_code: str | None):
    if not specialty_code:
        return []
    specialty = await Specialty.find_one({"code": specialty_code})
    # Accept both specialty codes and the names stored in medical records.
    values = [specialty_code]
    if specialty:
        values.append(specialty.name)
    records = await ClinicalMedicalRecord.find({"specialty": {"$in": values}}).to_list()
    return [record.id for record in records]


async def create(request: MRCreateRequest, created_by: str) -> ClinicalMedicalRecord:
    document = ClinicalMedicalRecord(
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
    specialty: str | None = None,
    is_active: bool | None = None,
    offset: int = 0,
    limit: int = 20,
) -> tuple[list[ClinicalMedicalRecord], int]:
    query = {}
    if q:
        query["$or"] = [
            {field: {"$regex": re.escape(q), "$options": "i"}}
            for field in ("code", "title")
        ]
    if specialty is not None:
        query["specialty"] = specialty
    if is_active is not None:
        query["is_active"] = is_active
    total = await ClinicalMedicalRecord.find(query).count()
    items = await ClinicalMedicalRecord.find(query).sort(
        [("created_at", -1), ("_id", -1)]
    ).skip(offset).limit(limit).to_list()
    return items, total

async def get_by_id(document_id: str) -> ClinicalMedicalRecord:
    document = await ClinicalMedicalRecord.get(require_object_id(document_id))
    if document is None:
        raise MedicalRecordNotFoundError("medical record not found")
    return document

async def _require_unused(document: ClinicalMedicalRecord) -> None:
    if document.is_used or await ClinicalAssessmentSession.find_one(
        {"medical_record_id": document.id}
    ):
        raise AssessmentVersionConflictError("Document has been used by an assessment session")

def _revision_filter(document: ClinicalMedicalRecord) -> dict:
    return {
        "_id": document.id,
        "$or": [
            {"bank_revision": document.bank_revision},
            *([{"bank_revision": {"$exists": False}}] if document.bank_revision == 0 else []),
        ],
    }

async def replace(document_id: str, request: MRReplaceRequest) -> ClinicalMedicalRecord:
    document = await get_by_id(document_id)
    await _require_unused(document)
    query = {**_revision_filter(document), "is_used": {"$ne": True}}
    values = request.model_dump()
    values["updated_at"] = datetime.now(timezone.utc)
    updated = await ClinicalMedicalRecord.get_motor_collection().find_one_and_update(
        query,
        {"$set": values, "$inc": {"bank_revision": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise AssessmentVersionConflictError("Document changed or was reserved by a session")
    return ClinicalMedicalRecord.model_validate(updated)

async def set_active(document_id: str, is_active: bool) -> ClinicalMedicalRecord:
    document = await get_by_id(document_id)
    if is_active:
        try:
            MRReplaceRequest.model_validate({
                **document.model_dump(mode="json"),
                "is_active": True,
            })
        except ValidationError as error:
            raise AssessmentValidationError(str(error)) from error
    updated = await ClinicalMedicalRecord.get_motor_collection().find_one_and_update(
        _revision_filter(document),
        {"$set": {"is_active": is_active, "updated_at": datetime.now(timezone.utc)},
         "$inc": {"bank_revision": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise AssessmentVersionConflictError("Document changed; retry with the latest version")
    return ClinicalMedicalRecord.model_validate(updated)

async def delete(document_id: str) -> None:
    document = await get_by_id(document_id)
    await _require_unused(document)
    deleted = await ClinicalMedicalRecord.get_motor_collection().delete_one(
        {**_revision_filter(document), "is_used": {"$ne": True}}
    )
    if deleted.deleted_count == 0:
        raise AssessmentVersionConflictError("Document changed or was reserved by a session")
