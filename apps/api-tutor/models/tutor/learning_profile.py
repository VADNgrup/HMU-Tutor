from models.training.knowledge_topic import TopicCompetencyKey
from models.learning_irt import IRTItem, IRTEstimate
from datetime import datetime, timezone
from typing import Annotated, Literal
from beanie import Document, Indexed, PydanticObjectId
from pydantic import BaseModel, Field

class LearningPathStep(BaseModel):
    id: PydanticObjectId
    step_order: int
    section: Literal["reinforcement", "unassessed"] = "reinforcement"
    reason: str | None = None
    content: dict | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class LearningPath(BaseModel):
    reinforcement: list[LearningPathStep] = Field(default_factory=list)
    unassessed: list[LearningPathStep] = Field(default_factory=list)

    def all_steps(self):
        return [step.model_copy(update={"section": section})
                for section in ("reinforcement", "unassessed")
                for step in sorted(getattr(self, section), key=lambda step: step.step_order)]

class LearningEvidence(BaseModel):
    irt: IRTItem | None = None
    evidence_code: str
    assessed_at: datetime
    assessment_id: PydanticObjectId
    source_type: str
    source_version: int = 1
    competency_codes: list[str] = Field(default_factory=list)
    topic_competencies: list[TopicCompetencyKey] = Field(default_factory=list)
    result: dict = Field(default_factory=dict)

class CompetencyTopicProgress(BaseModel):
    estimate: IRTEstimate = Field(default_factory=IRTEstimate)
    topic_code: str
    level: int | None = None
    evidence: list[LearningEvidence] = Field(default_factory=list)

class CompetencyProgress(BaseModel):
    evidence: list[LearningEvidence] = Field(default_factory=list)
    estimate: IRTEstimate = Field(default_factory=IRTEstimate)
    competency_code: str
    level: int | None = None
    topic_progress: list[CompetencyTopicProgress] = Field(default_factory=list)

class DomainCompetencyProgress(BaseModel):
    estimate: IRTEstimate = Field(default_factory=IRTEstimate)
    domain_code: str
    level: int | None = None
    competencies: list[CompetencyProgress] = Field(default_factory=list)

class FrameworkProgress(BaseModel):
    model_version: str | None = None
    framework_id: PydanticObjectId
    framework_version: int
    domain_competencies: list[DomainCompetencyProgress] = Field(default_factory=list)

class LearningProfile(Document):
    user_id: Annotated[PydanticObjectId, Indexed(unique=True)]
    specialty_code: str | None = None
    assessment_versions: dict[str, int] = Field(default_factory=dict)
    framework_progress: list[FrameworkProgress] = Field(default_factory=list)
    path_steps: LearningPath = Field(default_factory=LearningPath)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "tutor_learning_profiles"
