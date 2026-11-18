from models.learning_irt import ContentStatus
from datetime import datetime, timezone
import re
from beanie.exceptions import RevisionIdWasChanged
from beanie.odm.utils.encoder import Encoder
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models.training.knowledge_topic import TrainingKnowledgeTopic
from schemas.training.knowledge_topic import KnowledgeTopicCreateRequest, KnowledgeTopicReplaceRequest
from fastapi import HTTPException
from services.training.topic_graph_service import TopicGraphService
from models.training.competency_framework import TrainingCompetencyFramework
from pymongo import ReturnDocument


async def validate_competency_refs(refs):
    for ref in refs:
        framework = await TrainingCompetencyFramework.get(ref.framework_id)
        if (framework is None or framework.version != ref.framework_version
                or not any(item.code == ref.competency_code
                           for domain in framework.domain_competencies for item in domain.competencies)):
            raise HTTPException(status_code=422, detail="Invalid topic competency reference")


async def create(request: KnowledgeTopicCreateRequest, created_by: str) -> TrainingKnowledgeTopic:
    actor_id = parse_object_id(created_by)
    if actor_id is None:
        raise HTTPException(status_code=422, detail="Invalid creator ID")
    await validate_competency_refs(request.competency_refs)
    document = TrainingKnowledgeTopic(**request.model_dump(), created_by=actor_id)
    peers = await TopicGraphService().prepare_change(document)
    try:
        await document.insert()
    except DuplicateKeyError as error:
        raise HTTPException(status_code=409, detail="KnowledgeTopic code already exists") from error
    await TopicGraphService().save_peers(peers)
    return document


async def list(*, q: str | None = None, specialty_code: str | None = None,
               status: ContentStatus | None = None, offset: int = 0, limit: int = 20):
    query = {}
    if q:
        query["$or"] = [{field: {"$regex": re.escape(q), "$options": "i"}}
                        for field in ("code", "name")]
    if specialty_code is not None:
        query["specialty_code"] = specialty_code
    if status is not None:
        query["status"] = status
    total = await TrainingKnowledgeTopic.find(query).count()
    items = await TrainingKnowledgeTopic.find(query).sort(
        [("created_at", -1), ("_id", -1)]
    ).skip(offset).limit(limit).to_list()
    return items, total


async def get_by_id(document_id: str) -> TrainingKnowledgeTopic:
    oid = parse_object_id(document_id)
    if oid is None:
        raise HTTPException(status_code=422, detail="Invalid document ID")
    document = await TrainingKnowledgeTopic.get(oid)
    if document is None:
        raise HTTPException(status_code=404, detail="KnowledgeTopic not found")
    return document


async def replace(document_id: str, request: KnowledgeTopicReplaceRequest) -> TrainingKnowledgeTopic:
    document = await get_by_id(document_id)
    if document.status != "DRAFT":
        raise HTTPException(409, "Only DRAFT topics can be edited; copy a new version")
    await validate_competency_refs(request.competency_refs)
    candidate = TrainingKnowledgeTopic.model_validate({**document.model_dump(), **request.model_dump()})
    peers = await TopicGraphService().prepare_change(candidate, document.code)
    try:
        updated = await TrainingKnowledgeTopic.get_motor_collection().find_one_and_update(
            {"_id": document.id, "status": "DRAFT", "updated_at": document.updated_at},
            {"$set": {**Encoder().encode(request), "updated_at": datetime.now(timezone.utc)}},
            return_document=ReturnDocument.AFTER,
        )
    except (DuplicateKeyError, RevisionIdWasChanged) as error:
        raise HTTPException(status_code=409, detail="KnowledgeTopic code already exists") from error
    if updated is None:
        raise HTTPException(409, "Topic changed or was published")
    await TopicGraphService().save_peers(peers)
    return TrainingKnowledgeTopic.model_validate(updated)


async def delete(document_id: str) -> None:
    document = await get_by_id(document_id)
    if document.status != "DRAFT":
        raise HTTPException(409, "Only DRAFT topics can be deleted")
    references = await TrainingKnowledgeTopic.find_one({"$or": [
        {"prerequisites.topic_code": document.code},
        {"similars.topic_code": document.code},
    ]})
    if references is not None:
        raise HTTPException(status_code=409, detail="Topic is referenced by the graph")
    result = await TrainingKnowledgeTopic.get_motor_collection().delete_one({"_id": document.id, "status": "DRAFT"})
    if not result.deleted_count:
        raise HTTPException(409, "Topic changed or was published")
