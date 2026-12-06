from datetime import datetime
from typing import Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import Field

from models.enums import StationType


class StationBank(Document):
    title: str
    specialty_code: Optional[str] = None
    specialty: Optional[str] = None
    subject: str = ""
    description: Optional[str] = None
    type: Optional[StationType] = None

    created_by: Optional[PydanticObjectId] = None

    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_station_bank"
        indexes = [
            pymongo.IndexModel([("specialty", 1), ("subject", 1)]),
            pymongo.IndexModel([("specialty_code", 1), ("subject", 1)]),
        ]
