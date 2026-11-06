from datetime import datetime
from typing import List, Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field

from models.enums import QuestionType, RecordStatus


class QuestionOption(BaseModel):
    id: str
    label: str
    text: str


class VideoCheckpointItem(BaseModel):
    id: PydanticObjectId = Field(default_factory=PydanticObjectId, alias="_id")
    timestamp_seconds: int = Field(ge=0)
    question_content: str
    question_type: QuestionType
    options: Optional[List[QuestionOption]] = None
    accepted_answers: List[str] = Field(default_factory=list)
    score: float = Field(gt=0)
    time_limit_seconds: Optional[int] = None
    explanation: Optional[str] = None


class VideoCheckpointStation(Document):
    station_bank_id: PydanticObjectId
    status: RecordStatus = RecordStatus.INACTIVE

    title: str
    time_limit: int
    video_asset_id: PydanticObjectId

    instruction: Optional[str] = None
    checkpoints: List[VideoCheckpointItem] = Field(default_factory=list)

    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_video_checkpoint_stations"
        indexes = [
            pymongo.IndexModel([("station_bank_id", 1), ("status", 1)]),
            pymongo.IndexModel([("video_asset_id", 1)]),
        ]
