from datetime import datetime, timezone
import re
from math import isfinite
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models.clinical.case_cbd_config import ClinicalCaseCBDConfig, CaseCBDConfigRef
from models.clinical.medical_record import ClinicalMedicalRecord
from models.clinical.assessment_rubric import ClinicalAssessmentRubric
from models.clinical.enums import AssessmentType
from models.training.knowledge_topic import TrainingKnowledgeTopic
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
    if not config.questions:
        raise AssessmentValidationError("CBD config requires questions")
    record = await ClinicalMedicalRecord.get(config.medical_record_id)
    rubric = await ClinicalAssessmentRubric.get(config.rubric_id)
    if record is None or not record.is_active or record.version != config.medical_record_version:
        raise AssessmentValidationError("Config requires the specified active medical record version")
    if (rubric is None or not rubric.is_active or rubric.version != config.rubric_version
            or rubric.assessment_type != AssessmentType.CBD):
        raise AssessmentValidationError("Config requires the specified active CBD rubric version")
    from services.clinical.assessment_rubric_service import validate_competency_refs
    await validate_competency_refs(rubric.criterias)
    topics = await TrainingKnowledgeTopic.find({"code": {"$in": config.topic_codes}, "is_active": True}).to_list()
    if {topic.code for topic in topics} != set(config.topic_codes):
        raise AssessmentValidationError("Config topics must exist and be active")
    if not rubric.criterias:
        raise AssessmentValidationError("CBD rubric requires criteria")
    for criterion in rubric.criterias:
        if (not isfinite(criterion.weight) or criterion.weight < 0
                or (criterion.assessable_in_text and not criterion.levels)):
            raise AssessmentValidationError("CBD rubric requires finite weights and levels")
    criteria = {item.criterion_code: item for item in rubric.criterias}
    covered = set()
    for question in config.questions:
        criterion = criteria.get(question.criterion_code)
        if criterion is None or criterion.is_global or not criterion.assessable_in_text:
            raise AssessmentValidationError("Question must reference an assessable non-global CBD criterion")
        covered.add(criterion.criterion_code)
    required = {item.criterion_code for item in rubric.criterias if item.assessable_in_text and not item.is_global}
    if required - covered:
        raise AssessmentValidationError("CBD questions must cover all assessable rubric criteria")
    return record, rubric

async def create(request: CaseCBDConfigCreateRequest, created_by: str):
    await validate_config(request)
    document = ClinicalCaseCBDConfig(**request.model_dump(), created_by=object_id(created_by))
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
    await validate_config(request)
    return await mutate(document, request.model_dump(), draft_only=True)

async def set_status(config_id: str, status: str, actor_id: str):
    document = await get_by_id(config_id)
    if status == "DRAFT" and (document.status != "DRAFT" or document.approved_at):
        raise AssessmentVersionConflictError("A published config cannot return to draft")
    values = {"status": status}
    if status == "PUBLISHED" and document.mode != "basic":
        raise AssessmentValidationError("CBD advance mode is not implemented yet")
    if status == "PUBLISHED" and document.approved_at is None:
        record, rubric = await validate_config(document)
        # Pin source content using the same optimistic lock as session creation.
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
