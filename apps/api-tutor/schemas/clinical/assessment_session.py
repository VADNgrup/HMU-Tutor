from datetime import datetime, timezone
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from core.objectid import validate_object_id
from models.clinical.enums import AssessmentPhase, AssessmentType, SessionStatus
from models.clinical.assessment_session import AssessmentDrafts
from models.clinical.case_cbd_config import CaseCBDConfigRef, CBDTimingPolicy
from models.clinical.case_minicex_config import CaseMiniCEXConfigRef, MiniCEXTimingPolicy

# ---------------------------------------------------------------------
# Embedded payloads
# ---------------------------------------------------------------------

class CAContextPayload(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    clinical_setting: str | None = None
    rotation_name: str | None = None
    focus_areas: list[str] = Field(default_factory=list)
    expected_duration_minutes: int | None = Field(default=None, ge=1)

# ---------------------------------------------------------------------
# Requests
# ---------------------------------------------------------------------

class CASessionCreateRequest(BaseModel):
    assessment_type: AssessmentType
    learner_id: str
    class_id: str | None = None
    medical_record_id: str | None = None
    rubric_id: str | None = None
    case_minicex_config_id: str | None = None
    case_cbd_config_id: str | None = None
    assessment_context: CAContextPayload | None = None

    @field_validator(
        "learner_id",
        "class_id",
        "medical_record_id",
        "rubric_id",
        "case_minicex_config_id",
        "case_cbd_config_id",
    )
    @classmethod
    def validate_object_ids(cls, value):
        if value is None:
            return value
        return validate_object_id(value)

    @model_validator(mode="after")
    def validate_config(self):
        if self.assessment_type == AssessmentType.MINI_CEX:
            if self.case_minicex_config_id is None:
                raise ValueError("Mini-CEX requires case_minicex_config_id")
        elif self.assessment_type == AssessmentType.CBD:
            if self.case_cbd_config_id is None:
                raise ValueError("CBD requires case_cbd_config_id")
        elif self.medical_record_id is None or self.rubric_id is None:
            raise ValueError("Medical record and rubric IDs are required")
        if self.case_cbd_config_id and self.assessment_type != AssessmentType.CBD:
            raise ValueError("CBD config requires a CBD session")
        if self.case_minicex_config_id and self.assessment_type != AssessmentType.MINI_CEX:
            raise ValueError("Mini-CEX config requires a Mini-CEX session")
        return self

class CASessionCancelRequest(BaseModel):
    reason: str = Field(min_length=1)
    expected_version: int = Field(ge=1)


# ---------------------------------------------------------------------
# Responses
# ---------------------------------------------------------------------

class CASessionSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    code: str
    assessment_type: AssessmentType
    learner_id: str
    class_id: str | None = None
    status: SessionStatus
    phase: AssessmentPhase
    step: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime

    @field_validator(
        "id",
        "learner_id",
        "class_id",
        mode="before",
    )
    @classmethod
    def convert_object_ids_to_str(cls, value):
        return str(value) if value is not None else value

class CASessionDetailResponse(CASessionSummaryResponse):
    case_cbd_config_ref: CaseCBDConfigRef | None = None
    current_question_index: int = Field(default=0, ge=0)
    case_minicex_config_ref: CaseMiniCEXConfigRef | None = None
    server_now: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    timing_policy: CBDTimingPolicy | MiniCEXTimingPolicy | None = None
    phase_expires_at: datetime | None = None
    drafts: AssessmentDrafts = Field(default_factory=AssessmentDrafts)
    draft_revision: int = 0
    presentation_timed_out: bool = False
    medical_record_id: str
    medical_record_version: str
    topic_codes: list[str] = Field(default_factory=list)
    rubric_id: str
    rubric_version: str
    assessment_context: CAContextPayload | None = None
    cancelled_at: datetime | None = None
    cancellation_reason: str | None = None
    created_by: str
    updated_at: datetime
    version: int

    @field_validator(
        "medical_record_id",
        "rubric_id",
        "created_by",
        mode="before",
    )
    @classmethod
    def convert_detail_object_ids_to_str(cls, value):
        return str(value) if value is not None else value

class CASessionAllowedActionsResponse(BaseModel):
    session_id: str
    phase: AssessmentPhase
    step: str | None = None
    allowed_actions: list[str] = Field(default_factory=list)

    @field_validator("session_id", mode="before")
    @classmethod
    def convert_session_id_to_str(cls, value):
        return str(value) if value is not None else value

class CASessionListResponse(BaseModel):
    items: list[CASessionSummaryResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
