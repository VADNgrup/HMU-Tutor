from __future__ import annotations

from typing import TYPE_CHECKING
from models.learning_irt import ContentStatus
from datetime import datetime, timezone
import re
import unicodedata
from beanie.exceptions import RevisionIdWasChanged
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models.training.competency_framework import TrainingCompetencyFramework
from fastapi import HTTPException
from pymongo import ReturnDocument


if TYPE_CHECKING:
    from schemas.training.competency_framework import CompetencyFrameworkCreateRequest, CompetencyFrameworkReplaceRequest


def framework_code(major_specialty: str, version: int) -> str:
    major = "".join(character for character in unicodedata.normalize("NFKD", major_specialty)
                    if not unicodedata.combining(character)).strip().lower()
    prefix = {"noi khoa": "I", "ngoai khoa": "S"}.get(major)
    if prefix is None:
        raise ValueError("Framework major_specialty must be Nội khoa or Ngoại khoa")
    return f"CF-{prefix}-v{version}"


async def create(request: CompetencyFrameworkCreateRequest, created_by: str) -> TrainingCompetencyFramework:
    actor_id = parse_object_id(created_by)
    if actor_id is None:
        raise HTTPException(status_code=422, detail="Invalid creator ID")
    document = TrainingCompetencyFramework(**request.model_dump(), created_by=actor_id)
    try:
        await document.insert()
    except DuplicateKeyError as error:
        raise HTTPException(status_code=409, detail="CompetencyFramework code/version already exists") from error
    return document


async def list(
        *, 
        q: str | None = None, 
        major_specialty: str | None = None,
        status: ContentStatus | None = None,
        offset: int = 0, 
        limit: int = 20
    ):
    query = {}
    if q:
        query["$or"] = [{field: {"$regex": re.escape(q), "$options": "i"}} for field in ("code", "name")]
    
    if major_specialty is not None:
        query["major_specialty"] = major_specialty

    if status is not None:
        query["status"] = status
    total = await TrainingCompetencyFramework.find(query).count()
    items = await TrainingCompetencyFramework.find(query).sort(
        [("created_at", -1), ("_id", -1)]
    ).skip(offset).limit(limit).to_list()
    return items, total

async def get_by_id(document_id: str) -> TrainingCompetencyFramework:
    oid = parse_object_id(document_id)
    if oid is None:
        raise HTTPException(status_code=422, detail="Invalid document ID")
    document = await TrainingCompetencyFramework.get(oid)

    if document is None:
        raise HTTPException(status_code=404, detail="CompetencyFramework not found")
    return document

async def _require_unreferenced(document: TrainingCompetencyFramework) -> None:
    database = TrainingCompetencyFramework.get_motor_collection().database
    codes = [c.code for d in document.domain_competencies for c in d.competencies]
    if await database["training_knowledge_topics"].find_one({"competencies.key.competency_code": {"$in": codes}}):
        raise HTTPException(409, "Framework is referenced by a topic; create a new version")


async def replace(document_id: str, request: CompetencyFrameworkReplaceRequest) -> TrainingCompetencyFramework:
    document = await get_by_id(document_id)
    if document.status != "DRAFT":
        raise HTTPException(409, "Only DRAFT frameworks can be edited; copy a new version")
    await _require_unreferenced(document)
    values = request.model_dump()
    try:
        updated = await TrainingCompetencyFramework.get_motor_collection().find_one_and_update(
            {"_id": document.id, "status": "DRAFT", "updated_at": document.updated_at},
            {"$set": {**values, "updated_at": datetime.now(timezone.utc)}},
            return_document=ReturnDocument.AFTER,
        )

    except (DuplicateKeyError, RevisionIdWasChanged) as error:
        raise HTTPException(status_code=409, detail="CompetencyFramework code/version already exists") from error
    if updated is None:
        raise HTTPException(409, "Framework changed or was published")
    return TrainingCompetencyFramework.model_validate(updated)


async def delete(document_id: str) -> None:
    document = await get_by_id(document_id)
    if document.status != "DRAFT":
        raise HTTPException(409, "Only DRAFT frameworks can be deleted")
    await _require_unreferenced(document)
    result = await TrainingCompetencyFramework.get_motor_collection().delete_one({"_id": document.id, "status": "DRAFT"})
    if not result.deleted_count:
        raise HTTPException(409, "Framework changed or was published")
