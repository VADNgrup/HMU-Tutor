from services.clinical.medical_record_service import medical_record_ids
from datetime import datetime, timezone
import re
from beanie.odm.utils.encoder import Encoder
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models.clinical.case_cbd_config import ClinicalCaseCBDConfig, CaseCBDConfigRef
from models.clinical.medical_record import ClinicalMedicalRecord
from services.learning.irt_config_service import apply_framework_model_version
from schemas.clinical.case_cbd_config import CaseCBDConfigCreateRequest, CaseCBDConfigReplaceRequest
from services.clinical.errors import AssessmentNotFoundError, AssessmentValidationError, AssessmentVersionConflictError

def object_id(value):
    oid = parse_object_id(value)
    if oid is None:
        raise AssessmentValidationError("Invalid case config ID")
    return oid

async def get_by_id(config_id: str) -> ClinicalCaseCBDConfig:
    document = await ClinicalCaseCBDConfig.get(object_id(config_id))
    if document is None:
        raise AssessmentNotFoundError("CBD case config not found")
    return document

async def load_pinned(ref: CaseCBDConfigRef) -> ClinicalCaseCBDConfig:
    document = await get_by_id(ref.config_id)
    if document.version != ref.version or document.approved_at is None:
        raise AssessmentValidationError("Pinned CBD config is unavailable")
    return document

async def validate_config(config):
    record = await ClinicalMedicalRecord.get(config.medical_record_id)
    if record is None or not record.is_active or record.version != config.medical_record_version:
        raise AssessmentValidationError("Config requires the specified active medical record version")
    return record

async def content_values(request):
    values = Encoder().encode(request)
    for question, raw in zip(request.questions, values["questions"]):
        raw["irt"] = Encoder().encode(await apply_framework_model_version(
            question.irt, [pair.competency_code for pair in question.topic_competency]))
    values["skills"] = {code: Encoder().encode(await apply_framework_model_version(
        irt, [code])) for code, irt in request.skills.items()}
    return values

async def create(request: CaseCBDConfigCreateRequest, created_by: str):
    await validate_config(request)
    values = await content_values(request)
    document = ClinicalCaseCBDConfig(**values, created_by=object_id(created_by))
    try:
        await document.insert()
    except DuplicateKeyError as error:
        raise AssessmentVersionConflictError("Case config code/version already exists") from error
    return document

async def list(*, q=None, medical_record_id=None, status=None, offset=0, limit=20, latest_only=False, specialty_code=None):
    query = {}
    if q:
        query["$or"] = [{field: {"$regex": re.escape(q), "$options": "i"}} for field in ("code", "title")]
    if medical_record_id is not None:
        query["medical_record_id"] = object_id(medical_record_id)
    if status is not None:
        query["status"] = status
    if specialty_code is not None:
        ids = await medical_record_ids(specialty_code)
        if medical_record_id is not None:
            ids = [record_id for record_id in ids if record_id == query["medical_record_id"]]
        query["medical_record_id"] = {"$in": ids}
    if latest_only:
        rows = await ClinicalCaseCBDConfig.get_motor_collection().aggregate([
            {"$match": {"status": "PUBLISHED", "approved_at": {"$ne": None}}},
            {"$sort": {"code": 1, "version": -1}},
            {"$group": {"_id": "$code", "document": {"$first": "$$ROOT"}}},
            {"$replaceRoot": {"newRoot": "$document"}},
            {"$match": query},
            {"$sort": {"created_at": -1, "_id": -1}},
            {"$facet": {
                "items": [{"$skip": offset}, {"$limit": limit}],
                "total": [{"$count": "count"}],
            }},
        ]).to_list(length=1)
        result = rows[0]
        return ([ClinicalCaseCBDConfig.model_validate(item) for item in result["items"]],
                result["total"][0]["count"] if result["total"] else 0)
    total = await ClinicalCaseCBDConfig.find(query).count()
    items = await ClinicalCaseCBDConfig.find(query).sort([("created_at", -1), ("_id", -1)]).skip(offset).limit(limit).to_list()
    return items, total

async def mutate(document, values, *, draft_only=False):
    query = {"_id": document.id, "bank_revision": document.bank_revision}
    if draft_only:
        query.update(status="DRAFT", approved_at=None, is_used=False)
    updated = await ClinicalCaseCBDConfig.get_motor_collection().find_one_and_update(
        query, {"$set": {**values, "updated_at": datetime.now(timezone.utc)}, "$inc": {"bank_revision": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise AssessmentVersionConflictError("Config changed or is already published; create a new version")
    return ClinicalCaseCBDConfig.model_validate(updated)

async def replace(config_id: str, request: CaseCBDConfigReplaceRequest):
    document = await get_by_id(config_id)
    await validate_config(request)
    values = await content_values(request)
    return await mutate(document, values, draft_only=True)

async def set_status(config_id: str, status: str, actor_id: str):
    document = await get_by_id(config_id)
    if status == "DRAFT" and (document.status != "DRAFT" or document.approved_at):
        raise AssessmentVersionConflictError("A published config cannot return to draft")
    values = {"status": status}
    if status == "PUBLISHED" and document.approved_at is None:
        record = await validate_config(document)
        await record.get_motor_collection().update_one({"_id": record.id}, {"$set": {"is_used": True}})
        values.update(approved_by=object_id(actor_id), approved_at=datetime.now(timezone.utc))
    return await mutate(document, values)

async def copy_version(config_id: str, created_by: str):
    source = await get_by_id(config_id)
    latest = await ClinicalCaseCBDConfig.find({"code": source.code}).sort([("version", -1)]).first_or_none()
    fields = CaseCBDConfigCreateRequest.model_fields
    payload = source.model_dump(include=set(fields))
    payload["version"] = latest.version + 1
    return await create(CaseCBDConfigCreateRequest(**payload), created_by)

async def delete(config_id: str):
    document = await get_by_id(config_id)
    result = await ClinicalCaseCBDConfig.get_motor_collection().delete_one({
        "_id": document.id, "bank_revision": document.bank_revision,
        "status": "DRAFT", "approved_at": None, "is_used": False,
    })
    if not result.deleted_count:
        raise AssessmentVersionConflictError("Only an unused draft config can be deleted")
