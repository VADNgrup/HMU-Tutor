from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from models.clinical.enums import AssessmentType, CriterionLevelStatus, ResultStatus
from models.training.competency_framework import CompetencyRef
from models.clinical.case_cbd_config import CaseCBDConfigRef
from models.clinical.case_minicex_config import CaseMiniCEXConfigRef
from models.clinical.assessment_result import AssessmentRevision

# ---------------------------------------------------------------------
# Requests
# ---------------------------------------------------------------------

class LearnerSelfAssessmentRequest(BaseModel):
    performed_well: str | None = None
    needs_improvement: str | None = None
    expected_version: int = Field(ge=1)
    session_expected_version: int = Field(ge=1)

    @model_validator(mode="after")
    def validate_content(self):
        values = (
            self.performed_well,
            self.needs_improvement,
        )
        if not any(value and value.strip() for value in values):
            raise ValueError("Self-assessment must include at least one response")
        return self

# ---------------------------------------------------------------------
# Embedded responses
# ---------------------------------------------------------------------

class CriterionLevelPublicResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    criterion_code: str
    topic_codes: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    criterion_name: str
    weight: float
    status: CriterionLevelStatus
    level: int | None = None
    comment: str | None = None

class CriterionLevelReviewResponse(CriterionLevelPublicResponse):
    interaction_ids: list[str] = Field(default_factory=list)

    @field_validator("interaction_ids", mode="before")
    @classmethod
    def convert_interaction_ids_to_str(cls, values):
        if values is None:
            return []
        return [str(value) for value in values]


class CaseObservationScoreResponse(CriterionLevelPublicResponse):
    observation_code: str

class LearnerSelfAssessmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    performed_well: str | None = None
    needs_improvement: str | None = None
    submitted_at: datetime | None = None


class LearnerFeedbackResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    comment: str
    time: datetime


class CAFeedbackResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    overall_comment: str | None = None
    strengths: list[str] = Field(default_factory=list)
    areas_for_improvement: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------
# Result responses by audience
# ---------------------------------------------------------------------

class CAResultLearnerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    session_id: str
    version: int
    assessment_type: AssessmentType
    status: ResultStatus
    criterion_levels: list[CriterionLevelPublicResponse] = Field(default_factory=list)
    observation_scores: list[CaseObservationScoreResponse] = Field(default_factory=list)
    case_cbd_config_ref: CaseCBDConfigRef | None = None
    case_minicex_config_ref: CaseMiniCEXConfigRef | None = None
    revisions: list[AssessmentRevision] = Field(default_factory=list)
    learner_self_assessment: LearnerSelfAssessmentResponse | None = None
    feedback: CAFeedbackResponse | None = None
    action_plan: str | None = None
    learnerfeedback: LearnerFeedbackResponse | None = None
    finalized_at: datetime | None = None

    @field_validator("id", "session_id", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value):
        return str(value) if value is not None else value

class CAResultTeacherResponse(CAResultLearnerResponse):
    learner_id: str
    medical_record_id: str
    medical_record_version: str
    rubric_id: str
    rubric_version: str
    criterion_levels: list[CriterionLevelReviewResponse] = Field(default_factory=list)
    topic_codes: list[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    @field_validator(
        "learner_id",
        "medical_record_id",
        "rubric_id",
        mode="before",
    )
    @classmethod
    def convert_detail_object_ids_to_str(cls, value):
        return str(value) if value is not None else value

class CAResultStatusResponse(BaseModel):
    id: str
    session_id: str
    status: ResultStatus
    version: int
    updated_at: datetime

    @field_validator("id", "session_id", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value):
        return str(value) if value is not None else value


class CriterionLevelUpdate(BaseModel):
    criterion_code: str
    level: int
    detail: str | None = Field(default=None, max_length=1000)

class AssessmentReevaluationRequest(BaseModel):
    expected_version: int = Field(ge=1)
    criteria: list[CriterionLevelUpdate] = Field(min_length=1)
