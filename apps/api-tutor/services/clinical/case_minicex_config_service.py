from services.clinical.medical_record_service import medical_record_ids
from datetime import datetime, timezone
import re
from math import isfinite
from beanie.odm.utils.encoder import Encoder
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models.clinical.case_minicex_config import CaseMiniCEXCriterion, ClinicalCaseMiniCEXConfig, CaseMiniCEXConfigRef
from models.clinical.medical_record import ClinicalMedicalRecord
from models.clinical.assessment_rubric import ClinicalAssessmentRubric
from models.clinical.enums import AssessmentType
from models.training.knowledge_topic import TrainingKnowledgeTopic
from services.learning.profile_calculator import competency_key
from services.learning.irt_config_service import apply_framework_model_version
from schemas.clinical.case_minicex_config import CaseMiniCEXCriterionRequest, CaseMiniCEXConfigCreateRequest, CaseMiniCEXConfigReplaceRequest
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
    record = await ClinicalMedicalRecord.get(config.medical_record_id)
    rubric = await ClinicalAssessmentRubric.get(config.rubric_id)
    if record is None or not record.is_active or record.version != config.medical_record_version:
        raise AssessmentValidationError("Config requires the specified active medical record version")
    if (rubric is None or rubric.status != "PUBLISHED" or rubric.version != config.rubric_version
            or rubric.assessment_type != AssessmentType.MINI_CEX):
        raise AssessmentValidationError("Config requires the specified published rubric version/type")
    requested = {item.criterion_code: item for item in config.criterias}
    definitions = {item.criterion_code: item for item in rubric.criterias}
    if len(requested) != len(config.criterias) or not requested.keys() <= definitions.keys():
        raise AssessmentValidationError("Duplicate or unknown rubric criterion code")
    if isinstance(config, ClinicalCaseMiniCEXConfig) and requested.keys() != definitions.keys():
        raise AssessmentValidationError("Config must contain all criteria of the pinned rubric")
    criteria = []
    for definition in rubric.criterias:
        if not isfinite(definition.weight) or definition.weight < 0 or not definition.levels:
            raise AssessmentValidationError("Rubric requires finite weights and grading levels")
        values = definition.model_dump()
        override = requested.get(definition.criterion_code)
        if override is not None:
            values.update(override.model_dump(include=set(CaseMiniCEXCriterionRequest.model_fields), exclude={"description"}))
            if override.description is not None:
                values["description"] = override.description
        values["observations"] = values.get("observations") or None
        criterion = CaseMiniCEXCriterion(**values)
        criterion.irt = await apply_framework_model_version(criterion.irt, criterion.competency_refs)
        if criterion.observations and (criterion.is_global):
            raise AssessmentValidationError("Children require an eligible non-global criterion")
        criteria.append(criterion)
    codes = [item.code for criterion in criteria for item in criterion.observations or []]
    if len(codes) != len(set(codes)):
        raise AssessmentValidationError("Duplicate child code across criteria")
    from services.clinical.assessment_rubric_service import validate_competency_refs
    await validate_competency_refs(criteria)
    topic_codes = {code for criterion in criteria for code in criterion.topic_codes}
    topics = await TrainingKnowledgeTopic.find({"code": {"$in": sorted(topic_codes)}, "status": "PUBLISHED"}).to_list()
    if {topic.code for topic in topics} != topic_codes:
        raise AssessmentValidationError("Config topics must exist and be active")
    for criterion in criteria:
        item = criterion.irt
        if item is None:
            continue
        if item.model != "gpcm" or item.score_values != sorted(level.level for level in criterion.levels):
            raise AssessmentValidationError("IRT must match criterion grading scale")
        refs = {competency_key(ref) for ref in criterion.competency_refs}
        mismatched_topics = [topic.code for topic in topics if topic.code in criterion.topic_codes and
            not refs & {competency_key(ref) for ref in topic.competency_refs}
        ]
        if not criterion.topic_codes or mismatched_topics:
            competencies = ", ".join(
                f"{ref.competency_code} (framework {ref.framework_id}, version {ref.framework_version})"
                for ref in criterion.competency_refs
            ) or "(chưa chọn)"
            detail = (
                f"Tiêu chí '{criterion.criterion_code}' chưa chọn chủ đề. Hãy bổ sung chủ đề phù hợp."
                if not criterion.topic_codes else
                f"Chủ đề {', '.join(sorted(mismatched_topics))} chưa có năng lực chung với tiêu chí "
                f"'{criterion.criterion_code}'. Năng lực của tiêu chí: {competencies}. "
                "Nếu chủ đề đã chọn đúng, hãy bổ sung ít nhất một liên kết năng lực phù hợp cho chủ đề. "
                "Nếu chọn sai chủ đề hoặc năng lực, hãy chỉnh cấu hình tiêu chí."
            )
            raise AssessmentValidationError(
                f"Each criterion topic must share a competency with the criterion: {detail}"
            )
    return record, rubric, criteria

async def create(request: CaseMiniCEXConfigCreateRequest, created_by: str):
    _, _, criteria = await validate_config(request)
    values = Encoder().encode(request)
    values["criterias"] = Encoder().encode(criteria)
    document = ClinicalCaseMiniCEXConfig(**values, created_by=object_id(created_by))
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
        rows = await ClinicalCaseMiniCEXConfig.get_motor_collection().aggregate([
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
        return ([ClinicalCaseMiniCEXConfig.model_validate(item) for item in result["items"]],
                result["total"][0]["count"] if result["total"] else 0)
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
    _, _, criteria = await validate_config(request)
    values = Encoder().encode(request)
    values["criterias"] = Encoder().encode(criteria)
    return await mutate(document, values, draft_only=True)

async def set_status(config_id: str, status: str, actor_id: str):
    document = await get_by_id(config_id)
    if status == "DRAFT" and (document.status != "DRAFT" or document.approved_at):
        raise AssessmentVersionConflictError("A published config cannot return to draft")
    values = {"status": status}
    if status == "PUBLISHED" and document.approved_at is None:
        record, rubric, _ = await validate_config(document)
        if rubric.status != "PUBLISHED":
            raise AssessmentValidationError("Publishing config requires a PUBLISHED rubric")
        # Pin source content using the same optimistic lock as session creation.
        for source in (record, rubric):
            query = {"_id": source.id, **({"status": "PUBLISHED"} if source is rubric else {"is_active": True}), "$or": [
                {"bank_revision": source.bank_revision},
                *([{"bank_revision": {"$exists": False}}] if source.bank_revision == 0 else []),
            ]}
            if source is rubric:
                query["status"] = "PUBLISHED"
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
    payload["criterias"] = [item.model_dump(include=set(CaseMiniCEXCriterionRequest.model_fields)) for item in source.criterias]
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
