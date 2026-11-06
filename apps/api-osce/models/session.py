from datetime import datetime
from typing import Optional

import pymongo
from beanie import Document, PydanticObjectId

from models.enums import SessionStatus


class Session(Document):
    user_id: PydanticObjectId
    status: SessionStatus = SessionStatus.CREATED

    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    total_score: Optional[float] = None
    max_total_score: float = 0.0

    class Settings:
        name = "OSCE_sessions"
        indexes = [
            pymongo.IndexModel([("user_id", 1), ("started_at", -1)]),
        ]
