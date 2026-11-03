import enum
from datetime import datetime, timezone
from beanie import Document, Indexed, PydanticObjectId
from pydantic import Field, BaseModel, model_validator
from typing import Annotated, Literal
from models.training.competency_framework import CompetencyRef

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

class EvidenceRef(BaseModel):
    src_id: PydanticObjectId
    src_type: Literal["clinical_assessment", "theory_test"]

class TopicEvidence(BaseModel):
    topic_code: str
    question_ids: list[PydanticObjectId] = Field(default_factory=list)
    score: float | None = Field(default=None, ge=0, le=1, allow_inf_nan=False)

class CompetencyEvidence(CompetencyRef):
    question_ids: list[PydanticObjectId] = Field(default_factory=list)
    criterion_codes: list[str] = Field(default_factory=list)
    score: float = Field(ge=0, le=1, allow_inf_nan=False)

class LearningEvidence(EvidenceRef):
    occurred_at: datetime
    topics: list[TopicEvidence] = Field(default_factory=list)
    competencies: list[CompetencyEvidence] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_unique_topics(self):
        codes = [item.topic_code for item in self.topics]
        if len(codes) != len(set(codes)):
            raise ValueError("Evidence must contain at most one measurement per topic")
        return self

class TopicProgress(BaseModel):
    topic_code: str
    state: Literal["unassessed", "needs_practice", "developing", "mastered"] = "unassessed"
    mastery_score: float | None = Field(default=None, ge=0, le=1, allow_inf_nan=False)
    evidence_refs: list[EvidenceRef] = Field(default_factory=list)
    confused_topic_codes: list[str] = Field(default_factory=list)
    last_practiced_at: datetime | None = None

class CompetencyProgress(BaseModel):
    framework_id: PydanticObjectId | None = None
    framework_version: int | None = None
    competency_code: str
    level: int | None = None
    evidence_refs: list[EvidenceRef] = Field(default_factory=list)

class LearningProfile(Document):
    user_id: Annotated[PydanticObjectId, Indexed(unique=True)]
    specialty_code: str | None = None
    status: LearningProfileStatus = LearningProfileStatus.ACTIVE
    clinical_assessment_attempts: list[PydanticObjectId] = Field(default_factory=list)
    theory_test_attempts: list[PydanticObjectId] = Field(default_factory=list)
    topic_progress: list[TopicProgress] = Field(default_factory=list)
    competency_progress: list[CompetencyProgress] = Field(default_factory=list)
    evidence: list[LearningEvidence] = Field(default_factory=list)
    active_path_id: PydanticObjectId | None = None
    graph_version: str | None = None
    progress_version: int = 0
    path_steps: list[LearningPathStep] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "tutor_learning_profiles"
