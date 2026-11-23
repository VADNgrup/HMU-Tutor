from datetime import datetime
from typing import Optional

import pymongo
from beanie import Document, PydanticObjectId

from models.enums import AttemptStatus, StationType


class StationAttempt(Document):
    session_id: PydanticObjectId

    station_id: PydanticObjectId
    station_type: StationType
    index: int

    time_limit: int

    status: AttemptStatus = AttemptStatus.NOT_STARTED
    timer_started: bool = True
    activated_at: Optional[datetime] = None
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None

    class Settings:
        name = "OSCE_station_attempts"
        indexes = [
            pymongo.IndexModel([("session_id", 1), ("index", 1)], unique=True),
            pymongo.IndexModel([("session_id", 1), ("status", 1)]),
            pymongo.IndexModel(
                [("session_id", 1)],
                unique=True,
                partialFilterExpression={"status": "ACTIVE"},
            ),
        ]
