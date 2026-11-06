import enum
from datetime import datetime, timezone
from beanie import Document, Indexed, PydanticObjectId
from pydantic import Field, BaseModel, field_validator, model_validator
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

class CompetencyEvidence(CompetencyRef):
    topic_codes: list[str] = Field(default_factory=list)
    question_id: PydanticObjectId | None = None
    question_version: int | None = Field(default=None, ge=1)
    answered: bool | None = None
    criterion_code: str | None = None
    observation_code: str | None = None
    interaction_ids: list[PydanticObjectId] = Field(default_factory=list)
    level: int | None = None
    reviewed: bool = False
    score: float | None = Field(default=None, ge=0, le=1, allow_inf_nan=False)
    weight: float = Field(default=1, gt=0, allow_inf_nan=False)

class LearningEvidence(EvidenceRef):
    source_version: int = 1
    occurred_at: datetime
    medical_record_id: PydanticObjectId | None = None
    rubric_id: PydanticObjectId | None = None
    topic_codes: list[str] = Field(default_factory=list)
    observations: list[CompetencyEvidence] = Field(default_factory=list)
    question_ids: list[PydanticObjectId] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_observations(self):
        if self.src_type == "clinical_assessment" and (not self.medical_record_id or not self.rubric_id):
            raise ValueError("Clinical evidence requires medical record and rubric IDs")
        if len(self.question_ids) != len(set(self.question_ids)):
            raise ValueError("Duplicate source question ID")
        keys = []
        for item in self.observations:
            if len(item.topic_codes) != len(set(item.topic_codes)) or not set(item.topic_codes) <= set(self.topic_codes):
                raise ValueError("Observation topics must be unique and belong to the source")
            if self.src_type == "theory_test":
                if (item.question_id not in self.question_ids or item.question_version is None
                        or item.criterion_code is not None):
                    raise ValueError("Theory observation requires a question ID/version")
                unit = item.question_id
            else:
                if not item.criterion_code or (not item.interaction_ids and not item.reviewed) or item.question_id is not None:
                    raise ValueError("Clinical observation requires a criterion and cited interactions")
                unit = item.observation_code or item.criterion_code
            keys.append((unit, item.framework_id, item.framework_version, item.competency_code))
        if len(keys) != len(set(keys)):
            raise ValueError("Duplicate observation for the same competency and assessment item")
        return self

class EvidenceSummary(BaseModel):
    src_type: Literal["clinical_assessment", "theory_test"]
    score: float | None = Field(default=None, ge=0, le=1, allow_inf_nan=False)
    level: int | None = None
    observation_count: int = Field(ge=0)
    question_count: int | None = Field(default=None, ge=0)
    answered_question_count: int | None = Field(default=None, ge=0)
    required_question_count: int | None = Field(default=None, ge=1)
    status: Literal["insufficient_data", "needs_practice", "average", "good"] | None = None
    evidence_refs: list[EvidenceRef] = Field(default_factory=list)
    last_practiced_at: datetime | None = None

    @field_validator("last_practiced_at")
    @classmethod
    def normalize_timestamp(cls, value):
        return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value

class CompetencyTopicProgress(BaseModel):
    topic_code: str
    sources: list[EvidenceSummary] = Field(default_factory=list)
    prerequisite_topic_codes: list[str] = Field(default_factory=list)
    similar_topic_codes: list[str] = Field(default_factory=list)

class CompetencyProgress(CompetencyRef):
    level: int | None = None
    sources: list[EvidenceSummary] = Field(default_factory=list)
    topic_progress: list[CompetencyTopicProgress] = Field(default_factory=list)
    weak_topic_codes: list[str] = Field(default_factory=list)
    evidence_refs: list[EvidenceRef] = Field(default_factory=list)
    unmapped_evidence_refs: list[EvidenceRef] = Field(default_factory=list)

class LearningProfile(Document):
    user_id: Annotated[PydanticObjectId, Indexed(unique=True)]
    specialty_code: str | None = None
    status: LearningProfileStatus = LearningProfileStatus.ACTIVE
    clinical_assessment_attempts: list[PydanticObjectId] = Field(default_factory=list)
    theory_test_attempts: list[PydanticObjectId] = Field(default_factory=list)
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
