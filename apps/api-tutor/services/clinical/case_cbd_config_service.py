from services.clinical.case_criterion_service import copy_criteria, validate_criteria
from datetime import datetime, timezone
import re
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models.clinical.case_cbd_config import CaseCBDCriterion, CaseCBDCriterionRequest, ClinicalCaseCBDConfig, CaseCBDConfigRef
from models.clinical.medical_record import ClinicalMedicalRecord
from models.clinical.assessment_rubric import ClinicalAssessmentRubric
from models.clinical.enums import AssessmentType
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

async def validate_config(config, require_children=False):
    record = await ClinicalMedicalRecord.get(config.medical_record_id)
    rubric = await ClinicalAssessmentRubric.get(config.rubric_id)
    if record is None or not record.is_active or record.version != config.medical_record_version:
        raise AssessmentValidationError("Config requires the specified active medical record version")
    if (rubric is None or not rubric.is_active or rubric.version != config.rubric_version
            or rubric.assessment_type != AssessmentType.CBD):
        raise AssessmentValidationError("Config requires the specified active rubric version/type")
    await validate_criteria(config, rubric)
    if (require_children or config.status == "PUBLISHED") and not config.questions:
        raise AssessmentValidationError("Published config requires at least one question")
    codes = [item.code for item in config.questions]
    if len(codes) != len(set(codes)):
        raise AssessmentValidationError("Duplicate question code")
    for criterion in config.criterias:
        children = criterion.questions
        if children and (criterion.is_global or not criterion.assessable_in_text):
            raise AssessmentValidationError("Children require an assessable non-global criterion")
    return record, rubric


async def config_values(request):
    values = request.model_dump(exclude={"criterias"})
    values["criterias"] = await copy_criteria(request, CaseCBDCriterion, AssessmentType.CBD)
    await validate_config(ClinicalCaseCBDConfig.model_construct(**values))
    values["criterias"] = [criterion.model_dump() for criterion in values["criterias"]]
    return values

async def create(request: CaseCBDConfigCreateRequest, created_by: str):
    values = await config_values(request)
    document = ClinicalCaseCBDConfig(**values, created_by=object_id(created_by))
    try:
        await document.insert()
    except DuplicateKeyError as error:
        raise AssessmentVersionConflictError("Case config code/version already exists") from error
    return document

async def list(*, q=None, medical_record_id=None, status=None, offset=0, limit=20):
    query = {}
    if q:
        query["$or"] = [{field: {"$regex": re.escape(q), "$options": "i"}} for field in ("code", "title")]
    if medical_record_id is not None:
        query["medical_record_id"] = object_id(medical_record_id)
    if status is not None:
        query["status"] = status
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
    values = await config_values(request)
    return await mutate(document, values, draft_only=True)

async def set_status(config_id: str, status: str, actor_id: str):
    document = await get_by_id(config_id)
    if status == "DRAFT" and (document.status != "DRAFT" or document.approved_at):
        raise AssessmentVersionConflictError("A published config cannot return to draft")
    values = {"status": status}
    if status == "PUBLISHED" and document.approved_at is None:
        record, rubric = await validate_config(document, require_children=True)
        for source in (record, rubric):
            query = {"_id": source.id, "is_active": True, "$or": [
                {"bank_revision": source.bank_revision},
                *([{"bank_revision": {"$exists": False}}] if source.bank_revision == 0 else []),
            ]}
            result = await source.get_motor_collection().update_one(query, {"$set": {"is_used": True}, "$inc": {"bank_revision": 1}})
            if not result.matched_count:
                raise AssessmentVersionConflictError("Case or rubric changed while publishing config")
        values.update(approved_by=object_id(actor_id), approved_at=datetime.now(timezone.utc))
    return await mutate(document, values)

async def copy_version(config_id: str, created_by: str):
    source = await get_by_id(config_id)
    latest = await ClinicalCaseCBDConfig.find({"code": source.code}).sort([("version", -1)]).first_or_none()
    fields = CaseCBDConfigCreateRequest.model_fields
    payload = source.model_dump(include=set(fields))
    payload["criterias"] = [c.model_dump(include=set(CaseCBDCriterionRequest.model_fields)) for c in source.criterias]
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
