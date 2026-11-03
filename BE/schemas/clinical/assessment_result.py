from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from models.clinical.enums import AssessmentType, CriterionScoreStatus, ResultStatus
from models.training.competency_framework import CompetencyRef

# ---------------------------------------------------------------------
# Requests
# ---------------------------------------------------------------------

class LearnerSelfAssessmentRequest(BaseModel):
    performed_well: str | None = None
    needs_improvement: str | None = None
    missed_points: str | None = None
    would_change: str | None = None
    expected_version: int = Field(ge=1)
    session_expected_version: int = Field(ge=1)

    @model_validator(mode="after")
    def validate_content(self):
        values = (
            self.performed_well,
            self.needs_improvement,
            self.missed_points,
            self.would_change,
        )
        if not any(value and value.strip() for value in values):
            raise ValueError("Self-assessment must include at least one response")
        return self

class LearnerReflectionRequest(BaseModel):
    lessons_learned: str | None = None
    performed_well: str | None = None
    needs_improvement: str | None = None
    expected_version: int = Field(ge=1)
    session_expected_version: int = Field(ge=1)

    @model_validator(mode="after")
    def validate_content(self):
        values = (
            self.lessons_learned,
            self.performed_well,
            self.needs_improvement,
        )
        if not any(value and value.strip() for value in values):
            raise ValueError("Reflection must include at least one response")
        return self

class TeacherReviewRequest(BaseModel):
    comment: str | None = None
    criterion_topic_codes: dict[str, list[str]] = Field(default_factory=dict)
    expected_version: int = Field(ge=1)
    session_expected_version: int = Field(ge=1)

    @field_validator("criterion_topic_codes")
    @classmethod
    def validate_topic_codes(cls, value):
        if any(not key.strip() or any(not code.strip() for code in codes)
               or len(codes) != len(set(codes)) for key, codes in value.items()):
            raise ValueError("Criterion/topic codes must be non-blank and topics unique")
        return value

class SatisfactionSubmitRequest(BaseModel):
    score: int = Field(ge=1, le=10)
    expected_version: int = Field(ge=1)

# ---------------------------------------------------------------------
# Embedded responses
# ---------------------------------------------------------------------

class CriterionScorePublicResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    criterion_code: str
    topic_codes: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    criterion_name: str
    weight: float
    status: CriterionScoreStatus
    level: int | None = None
    score: float | None = None
    comment: str | None = None

class CriterionScoreReviewResponse(CriterionScorePublicResponse):
    interaction_ids: list[str] = Field(default_factory=list)

    @field_validator("interaction_ids", mode="before")
    @classmethod
    def convert_interaction_ids_to_str(cls, values):
        if values is None:
            return []
        return [str(value) for value in values]

class LearnerSelfAssessmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    performed_well: str | None = None
    needs_improvement: str | None = None
    missed_points: str | None = None
    would_change: str | None = None
    submitted_at: datetime | None = None


class LearnerReflectionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    lessons_learned: str | None = None
    performed_well: str | None = None
    needs_improvement: str | None = None
    submitted_at: datetime | None = None


class CAFeedbackResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    overall_comment: str | None = None
    strengths: list[str] = Field(default_factory=list)
    areas_for_improvement: list[str] = Field(default_factory=list)


class TeacherReviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    reviewer_id: str
    comment: str | None = None
    reviewed_at: datetime

    @field_validator("reviewer_id", mode="before")
    @classmethod
    def convert_reviewer_id_to_str(cls, value):
        return str(value) if value is not None else value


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
    criterion_scores: list[CriterionScorePublicResponse] = Field(default_factory=list)
    final_score: float | None = None
    learner_self_assessment: LearnerSelfAssessmentResponse | None = None
    feedback: CAFeedbackResponse | None = None
    action_plan: str | None = None
    learner_reflection: LearnerReflectionResponse | None = None
    teacher_review: TeacherReviewResponse | None = None
    teacher_satisfaction_score: int | None = Field(default=None, ge=1, le=10)
    learner_satisfaction_score: int | None = Field(default=None, ge=1, le=10)
    finalized_at: datetime | None = None

    @field_validator("id", "session_id", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value):
        return str(value) if value is not None else value

class CAResultTeacherResponse(CAResultLearnerResponse):
    learner_id: str
    assessor_id: str | None = None
    medical_record_id: str
    medical_record_version: str
    rubric_id: str
    rubric_version: str
    criterion_scores: list[CriterionScoreReviewResponse] = Field(default_factory=list)
    topic_codes: list[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    @field_validator(
        "learner_id",
        "assessor_id",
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
