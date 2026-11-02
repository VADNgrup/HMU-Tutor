import enum
from datetime import datetime, timezone
from beanie import Document, Indexed, PydanticObjectId
from pydantic import Field, BaseModel
from typing import Annotated


class StepStatus(str, enum.Enum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    MASTERED = "MASTERED"

class LearningProfileStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"

class LearningPathStep(BaseModel):
    id: PydanticObjectId 
    step_order: int
    status: StepStatus = StepStatus.PENDING
    reason: str | None = None
    content: dict | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class LearningProfile(Document):
    user_id: Annotated[PydanticObjectId, Indexed(unique=True)]
    specialty_code: str | None = None
    status: LearningProfileStatus = LearningProfileStatus.ACTIVE
    path_steps: list[LearningPathStep] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "Tutor_learning_profiles"
