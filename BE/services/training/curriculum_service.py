from datetime import datetime, timezone
import re
from beanie.exceptions import RevisionIdWasChanged
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models.training.curriculum import TrainingCurriculum
from schemas.training.curriculum import CurriculumCreateRequest, CurriculumReplaceRequest
from fastapi import HTTPException

async def create(request: CurriculumCreateRequest, created_by: str) -> TrainingCurriculum:
    actor_id = parse_object_id(created_by)
    if actor_id is None:
        raise HTTPException(status_code=422, detail="Invalid creator ID")
    document = TrainingCurriculum(**request.model_dump(), created_by=actor_id)

    try:
        await document.insert()
    except DuplicateKeyError as error:
        raise HTTPException(status_code=409, detail="Curriculum code/version already exists") from error
    return document

async def list(*, q: str | None = None, specialty_code: str | None = None,
               is_active: bool | None = None, offset: int = 0, limit: int = 20):
    query = {}
    if q:
        query["$or"] = [{field: {"$regex": re.escape(q), "$options": "i"}} for field in ("code", "name")]
    
    if specialty_code is not None:
        query["specialty_code"] = specialty_code

    if is_active is not None:
        query["is_active"] = is_active
    total = await TrainingCurriculum.find(query).count()
    items = await TrainingCurriculum.find(query).sort(
        [("created_at", -1), ("_id", -1)]
    ).skip(offset).limit(limit).to_list()
    return items, total

async def get_by_id(document_id: str) -> TrainingCurriculum:
    oid = parse_object_id(document_id)
    if oid is None:
        raise HTTPException(status_code=422, detail="Invalid document ID")
    document = await TrainingCurriculum.get(oid)
    if document is None:
        raise HTTPException(status_code=404, detail="Curriculum not found")
    return document

async def replace(document_id: str, request: CurriculumReplaceRequest) -> TrainingCurriculum:
    document = await get_by_id(document_id)
    try:
        await document.set({**request.model_dump(), "updated_at": datetime.now(timezone.utc)})

    except (DuplicateKeyError, RevisionIdWasChanged) as error:
        raise HTTPException(status_code=409, detail="Curriculum code/version already exists") from error
    return document

async def delete(document_id: str) -> None:
    document = await get_by_id(document_id)
    await document.delete()
