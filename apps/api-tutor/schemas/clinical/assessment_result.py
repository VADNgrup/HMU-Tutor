from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from models.clinical.enums import AssessmentType, ResultStatus
from models.clinical.case_cbd_config import CaseCBDConfigRef
from models.clinical.case_minicex_config import CaseMiniCEXConfigRef
from models.clinical.assessment_result import CompetencyScore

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
    competency_scores: list[CompetencyScore] = Field(default_factory=list)
    cbd_form: dict | None = None
    minicex_form: dict | None = None
    case_cbd_config_ref: CaseCBDConfigRef | None = None
    case_minicex_config_ref: CaseMiniCEXConfigRef | None = None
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
    created_at: datetime
    updated_at: datetime

    @field_validator(
        "learner_id",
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
