from datetime import datetime, timezone
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field
from pymongo import IndexModel

class Course(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    round: int = Field(ge=1)
    topic_codes: list[str] = Field(default_factory=list)

class TrainingCurriculum(Document):
    code: str
    name: str
    version: int = Field(default=1, ge=1)
    specialty_code: str
    courses: list[Course] = Field(default_factory=list)
    is_active: bool = True
    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "training_curriculums"
        indexes = [IndexModel([("code", 1), ("version", 1)], unique=True)]
