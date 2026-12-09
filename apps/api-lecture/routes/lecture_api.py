from datetime import datetime, timezone
from typing import Dict, List, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from beanie import PydanticObjectId
from models.lecture import InteractiveLecture, LectureScene
from services.context_loader import resolve_topic_context
from services.slide_generator import (
    answer_scene_question,
    generate_slide_lecture,
    regenerate_single_scene,
)

router = APIRouter(prefix="/api/v1/lectures", tags=["Interactive Lectures"])


class GenerateLectureRequest(BaseModel):
    topic_code: str
    topic_name: str
    weak_reason: Optional[str] = None
    force_regenerate: bool = False


class UpdateLectureRequest(BaseModel):
    scenes: List[LectureScene]


class AskSceneRequest(BaseModel):
    scene_id: str
    question: str
    history: List[Dict[str, str]] = Field(default_factory=list)


def _serialize(lecture: InteractiveLecture) -> dict:
    data = lecture.model_dump()
    data["id"] = str(lecture.id)
    return data


@router.post("/generate")
async def generate_lecture(req: GenerateLectureRequest):
    existing = await InteractiveLecture.find_one(
        InteractiveLecture.topic_code == req.topic_code
    )
    now = datetime.now(timezone.utc)
    if existing and existing.scenes and not req.force_regenerate:
        created_at = existing.created_at
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        age_seconds = (now - created_at).total_seconds()
        if age_seconds < 86400:
            return _serialize(existing)
        else:
            await existing.delete()
            existing = None

    context_text, source_type, source_refs, _ = await resolve_topic_context(
        req.topic_code, req.topic_name, req.weak_reason
    )
    lecture = await generate_slide_lecture(
        topic_code=req.topic_code,
        topic_name=req.topic_name,
        context_text=context_text,
        source_type=source_type,
        source_refs=source_refs,
    )
    if existing:
        await existing.delete()
    return _serialize(lecture)


@router.post("/{lecture_id}/ask")
async def ask_in_lecture(lecture_id: str, req: AskSceneRequest):
    try:
        oid = PydanticObjectId(lecture_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid lecture id")
    lecture = await InteractiveLecture.get(oid)
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    answer = await answer_scene_question(
        lecture=lecture,
        scene_id=req.scene_id,
        question=req.question,
        history=req.history,
    )
    return {"answer": answer, "speaker": "Giảng viên lâm sàng"}


class RegenerateSceneRequest(BaseModel):
    feedback: str


@router.post("/{lecture_id}/scenes/{scene_id}/regenerate")
async def regenerate_scene(lecture_id: str, scene_id: str, req: RegenerateSceneRequest):
    try:
        oid = PydanticObjectId(lecture_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid lecture id")
    lecture = await InteractiveLecture.get(oid)
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")

    context_text, _, _, _ = await resolve_topic_context(
        lecture.topic_code, lecture.topic_name, req.feedback
    )
    try:
        updated = await regenerate_single_scene(
            lecture=lecture,
            scene_id=scene_id,
            feedback=req.feedback,
            context_text=context_text,
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    return _serialize(updated)


@router.get("/by-topic/{topic_code}")
async def get_lecture_by_topic(topic_code: str):
    lecture = await InteractiveLecture.find_one(
        InteractiveLecture.topic_code == topic_code
    )
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    return _serialize(lecture)


@router.put("/{lecture_id}")
async def update_lecture(lecture_id: str, req: UpdateLectureRequest):
    try:
        oid = PydanticObjectId(lecture_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid lecture id")
    lecture = await InteractiveLecture.get(oid)
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    lecture.scenes = req.scenes
    lecture.updated_at = datetime.now(timezone.utc)
    await lecture.save()
    return _serialize(lecture)


@router.get("/{lecture_id}")
async def get_lecture(lecture_id: str):
    try:
        oid = PydanticObjectId(lecture_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid lecture id")
    lecture = await InteractiveLecture.get(oid)
    if not lecture:
        raise HTTPException(status_code=404, detail="Lecture not found")
    return _serialize(lecture)
