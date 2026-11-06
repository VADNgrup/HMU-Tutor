from datetime import datetime, timezone
import re
from math import isfinite
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models.clinical.case_minicex_config import ClinicalCaseMiniCEXConfig, CaseMiniCEXConfigRef
from models.clinical.medical_record import ClinicalMedicalRecord
from models.clinical.assessment_rubric import ClinicalAssessmentRubric
from models.clinical.enums import AssessmentType
from models.training.knowledge_topic import TrainingKnowledgeTopic
from schemas.clinical.case_minicex_config import CaseMiniCEXConfigCreateRequest, CaseMiniCEXConfigReplaceRequest
from services.clinical.errors import AssessmentNotFoundError, AssessmentValidationError, AssessmentVersionConflictError

def object_id(value):
    oid = parse_object_id(value)
    if oid is None:
        raise AssessmentValidationError("Invalid case config ID")
    return oid

async def get_by_id(config_id: str) -> ClinicalCaseMiniCEXConfig:
    document = await ClinicalCaseMiniCEXConfig.get(object_id(config_id))
    if document is None:
        raise AssessmentNotFoundError("Mini-CEX case config not found")
    return document

async def load_pinned(ref: CaseMiniCEXConfigRef) -> ClinicalCaseMiniCEXConfig:
    document = await get_by_id(ref.config_id)
    if document.version != ref.version or document.approved_at is None:
        raise AssessmentValidationError("Pinned Mini-CEX config is unavailable")
    return document

async def validate_config(config):
    if not config.observations:
        raise AssessmentValidationError("Mini-CEX config requires case observations")
    record = await ClinicalMedicalRecord.get(config.medical_record_id)
    rubric = await ClinicalAssessmentRubric.get(config.rubric_id)
    if record is None or not record.is_active or record.version != config.medical_record_version:
        raise AssessmentValidationError("Config requires the specified active medical record version")
    if (rubric is None or not rubric.is_active or rubric.version != config.rubric_version
            or rubric.assessment_type != AssessmentType.MINI_CEX):
        raise AssessmentValidationError("Config requires the specified active Mini-CEX rubric version")
    from services.clinical.assessment_rubric_service import validate_competency_refs
    await validate_competency_refs(rubric.criterias)
    topics = await TrainingKnowledgeTopic.find({"code": {"$in": config.topic_codes}, "is_active": True}).to_list()
    if {topic.code for topic in topics} != set(config.topic_codes):
        raise AssessmentValidationError("Config topics must exist and be active")
    by_code = {topic.code: topic for topic in topics}
    criteria = {item.criterion_code: item for item in rubric.criterias}
    for item in config.observations:
        criterion = criteria.get(item.criterion_code)
        if criterion is None or criterion.is_global or item.code in criteria:
            raise AssessmentValidationError("Observation must reference a non-global rubric criterion with its own code")
        if (not isfinite(criterion.weight) or criterion.weight < 0 or not criterion.levels
                or any(not isfinite(level.score_value) or level.score_value < 0 for level in criterion.levels)
                or max(level.score_value for level in criterion.levels) <= 0):
            raise AssessmentValidationError("Observation parent requires valid weights and a positive rubric score scale")
        parent_refs = {(r.framework_id, r.framework_version, r.competency_code) for r in criterion.competency_refs}
        refs = item.competency_refs or criterion.competency_refs
        if item.topic_codes and not refs:
            raise AssessmentValidationError("A topic observation requires competency references on its rubric criterion")
        if any((r.framework_id, r.framework_version, r.competency_code) not in parent_refs for r in refs):
            raise AssessmentValidationError("Observation competencies must belong to its rubric criterion")
        for code in item.topic_codes:
            declared = {(r.framework_id, r.framework_version, r.competency_code) for r in by_code[code].competency_refs}
            if declared and any((r.framework_id, r.framework_version, r.competency_code) not in declared for r in refs):
                raise AssessmentValidationError("Observation competency is not linked to topic")
    return record, rubric

async def create(request: CaseMiniCEXConfigCreateRequest, created_by: str):
    await validate_config(request)
    document = ClinicalCaseMiniCEXConfig(**request.model_dump(), created_by=object_id(created_by))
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
    total = await ClinicalCaseMiniCEXConfig.find(query).count()
    items = await ClinicalCaseMiniCEXConfig.find(query).sort([("created_at", -1), ("_id", -1)]).skip(offset).limit(limit).to_list()
    return items, total

async def mutate(document, values, *, draft_only=False):
    query = {"_id": document.id, "bank_revision": document.bank_revision}
    if draft_only:
        query.update(status="DRAFT", approved_at=None, is_used=False)
    updated = await ClinicalCaseMiniCEXConfig.get_motor_collection().find_one_and_update(
        query, {"$set": {**values, "updated_at": datetime.now(timezone.utc)}, "$inc": {"bank_revision": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise AssessmentVersionConflictError("Config changed or is already published; create a new version")
    return ClinicalCaseMiniCEXConfig.model_validate(updated)

async def replace(config_id: str, request: CaseMiniCEXConfigReplaceRequest):
    document = await get_by_id(config_id)
    await validate_config(request)
    return await mutate(document, request.model_dump(), draft_only=True)

async def set_status(config_id: str, status: str, actor_id: str):
    document = await get_by_id(config_id)
    if status == "DRAFT" and (document.status != "DRAFT" or document.approved_at):
        raise AssessmentVersionConflictError("A published config cannot return to draft")
    values = {"status": status}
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
    latest = await ClinicalCaseMiniCEXConfig.find({"code": source.code}).sort([("version", -1)]).first_or_none()
    fields = CaseMiniCEXConfigCreateRequest.model_fields
    payload = source.model_dump(include=set(fields))
    payload["version"] = latest.version + 1
    return await create(CaseMiniCEXConfigCreateRequest(**payload), created_by)

async def delete(config_id: str):
    document = await get_by_id(config_id)
    result = await ClinicalCaseMiniCEXConfig.get_motor_collection().delete_one({
        "_id": document.id, "bank_revision": document.bank_revision,
        "status": "DRAFT", "approved_at": None, "is_used": False,
    })
    if not result.deleted_count:
        raise AssessmentVersionConflictError("Only an unused draft config can be deleted")
