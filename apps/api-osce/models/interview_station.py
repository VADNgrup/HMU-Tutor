from datetime import datetime
from typing import Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import Field

from models.enums import RecordStatus


class InterviewStation(Document):
    specialty_code: Optional[str] = None

    status: RecordStatus = RecordStatus.INACTIVE

    title: str
    time_limit: int
    max_score: float

    patient_profile_id: PydanticObjectId
    instruction: Optional[str] = None
    opening_message: Optional[str] = None

    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_interview_stations"
        indexes = [
            pymongo.IndexModel([("specialty_code", 1), ("status", 1), ("updated_at", -1), ("_id", -1)]),
        ]
