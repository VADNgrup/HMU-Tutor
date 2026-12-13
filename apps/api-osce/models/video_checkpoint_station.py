from datetime import datetime
from typing import List, Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field, PositiveFloat

from models.enums import QuestionType, RecordStatus


class VideoCheckpointItem(BaseModel):
    id: PydanticObjectId = Field(default_factory=PydanticObjectId, alias="_id")
    timestamp_seconds: int = Field(ge=0)
    question_content: str
    question_type: QuestionType = QuestionType.SHORT_ANSWER
    accepted_answers: List[str] = Field(default_factory=list)
    score: float = Field(gt=0)
    time_limit_seconds: Optional[int] = None
    explanation: Optional[str] = None


class VideoCheckpointStation(Document):
    specialty_code: Optional[str] = None
    status: RecordStatus = RecordStatus.INACTIVE

    title: str
    time_limit: int
    video_asset_id: PydanticObjectId
    video_duration_seconds: Optional[PositiveFloat] = Field(default=None, allow_inf_nan=False)

    instruction: Optional[str] = None
    checkpoints: List[VideoCheckpointItem] = Field(default_factory=list)

    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_video_checkpoint_stations"
        indexes = [
            pymongo.IndexModel([("specialty_code", 1), ("status", 1), ("updated_at", -1), ("_id", -1)]),
            pymongo.IndexModel([("video_asset_id", 1)]),
        ]
