import enum
from datetime import datetime, timezone
from typing import Annotated
from beanie import Document, Indexed, PydanticObjectId
from pydantic import BaseModel, Field
from models.training.competency_framework import CompetencyRef

class StepStatus(str, enum.Enum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    MASTERED = "MASTERED"

class LearningPathStep(BaseModel):
    id: PydanticObjectId
    step_order: int
    status: StepStatus = StepStatus.PENDING
    reason: str | None = None
    content: dict | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class LearningEvidence(BaseModel):
    evidence_code: str
    assessed_at: datetime
    assessment_id: PydanticObjectId
    source_type: str
    source_version: int = 1
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    topic_codes: list[str] = Field(default_factory=list)
    result: dict = Field(default_factory=dict)

class CompetencyTopicProgress(BaseModel):
    topic_code: str
    level: int | None = None
    evidence: list[LearningEvidence] = Field(default_factory=list)

class CompetencyProgress(BaseModel):
    competency_code: str
    level: int | None = None
    topic_progress: list[CompetencyTopicProgress] = Field(default_factory=list)
    direct_evidence: list[LearningEvidence] = Field(default_factory=list)

class DomainCompetencyProgress(BaseModel):
    domain_code: str
    level: int | None = None
    competencies: list[CompetencyProgress] = Field(default_factory=list)

class FrameworkProgress(BaseModel):
    framework_id: PydanticObjectId
    framework_version: int
    domain_competencies: list[DomainCompetencyProgress] = Field(default_factory=list)

class LearningProfile(Document):
    user_id: Annotated[PydanticObjectId, Indexed(unique=True)]
    specialty_code: str | None = None
    framework_progress: list[FrameworkProgress] = Field(default_factory=list)
    path_steps: list[LearningPathStep] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "tutor_learning_profiles"
