from datetime import datetime
from typing import Literal, Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel

from models.enums import SessionStatus
from models.osce_exam import ExamPosition


class ExamSessionSnapshot(BaseModel):
    version: Literal[1, 2] = 2
    code: str
    title: str
    instruction: str
    specialty_code: str
    specialty_name: str
    major_specialty: str
    exam_revision: int
    positions: list[ExamPosition]
    captured_at: datetime
    source: Literal["DRAFT", "PUBLISHED"] = "PUBLISHED"
    edit_version: Optional[int] = None


class Session(Document):
    user_id: PydanticObjectId
    status: SessionStatus = SessionStatus.CREATED

    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    total_score: Optional[float] = None
    max_total_score: float = 0.0
    exam_id: Optional[PydanticObjectId] = None
    exam_revision: Optional[int] = None
    specialty_code: Optional[str] = None
    exam_snapshot: Optional[ExamSessionSnapshot] = None
    purpose: Literal["STANDARD", "PREVIEW"] = "STANDARD"
    initialization_state: Literal["PREPARING", "READY", "FAILED"] = "READY"
    allocation_token: Optional[str] = None
    allocation_lease_until: Optional[datetime] = None
    active_user_id: Optional[PydanticObjectId] = None
    created_at: Optional[datetime] = None

    class Settings:
        name = "OSCE_sessions"
        bson_encoders = {ExamPosition: lambda position: position.model_dump()}
        indexes = [
            pymongo.IndexModel([("user_id", 1), ("started_at", -1)]),
            pymongo.IndexModel([("active_user_id", 1)], unique=True,
                              partialFilterExpression={"active_user_id": {"$type": "objectId"}}),
            pymongo.IndexModel([("purpose", 1), ("initialization_state", 1), ("status", 1)]),
            pymongo.IndexModel([("exam_id", 1)]),
        ]
