from datetime import datetime
from typing import List, Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field

from models.enums import RecordStatus


class TheoryQuestion(BaseModel):
    id: PydanticObjectId = Field(alias="_id", default_factory=PydanticObjectId)
    question_content: str
    explanation: Optional[str] = None
    media_asset_id: Optional[PydanticObjectId] = None
    accepted_answers: List[str] = Field(default_factory=list)
    score: float


class TheoryStation(Document):
    specialty_code: Optional[str] = None

    status: RecordStatus = RecordStatus.INACTIVE

    title: str
    time_limit: int

    theory_questions: List[TheoryQuestion] = Field(default_factory=list)

    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_theory_stations"
        indexes = [
            pymongo.IndexModel([("specialty_code", 1), ("status", 1), ("updated_at", -1), ("_id", -1)]),
        ]
