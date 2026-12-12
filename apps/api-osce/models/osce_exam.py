from datetime import datetime, timezone
from typing import Literal, Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, StrictInt

from models.enums import RecordStatus, StationType


class ExamPosition(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    id: str = Field(min_length=1)
    station_type: Optional[StationType] = None
    selection_mode: Literal["FIXED", "RANDOM"] = Field(default="FIXED", exclude=True)
    station_id: Optional[PydanticObjectId] = None
    bank_ids: list[PydanticObjectId] = Field(default_factory=list, exclude=True)
    time_limit_override: Optional[StrictInt] = Field(default=None, gt=0)


class ExamDefinition(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = ""
    specialty_code: Optional[str] = None
    instruction: str = ""
    positions: list[ExamPosition] = Field(default_factory=list)


class OsceExam(Document):
    code: str
    status: RecordStatus = RecordStatus.INACTIVE
    draft: ExamDefinition = Field(default_factory=ExamDefinition)
    edit_version: int = 1
    published: Optional[ExamDefinition] = None
    published_revision: int = 0
    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    published_at: Optional[datetime] = None

    class Settings:
        name = "OSCE_exams"
        bson_encoders = {ExamPosition: lambda position: position.model_dump()}
        indexes = [
            pymongo.IndexModel([("code", 1)], unique=True),
            pymongo.IndexModel([("status", 1), ("published.specialty_code", 1)]),
            pymongo.IndexModel([("updated_at", -1)]),
        ]
