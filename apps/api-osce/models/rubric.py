from datetime import datetime
from typing import List, Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field


class RubricLevel(BaseModel):
    min_score: float
    max_score: float
    description: str


class Rubric(Document):
    station_id: PydanticObjectId
    display_order: int = 0

    title: str
    description: Optional[str] = None

    levels: List[RubricLevel] = Field(default_factory=list)

    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_rubrics"
        indexes = [
            pymongo.IndexModel([("station_id", 1), ("display_order", 1)]),
        ]
