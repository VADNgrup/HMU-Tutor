from pydantic import BaseModel, Field, field_validator
from typing import Annotated
from beanie import Indexed, Document, PydanticObjectId
from datetime import datetime, timezone
from models.clinical.enums import AssessmentType, AssessmentPhase, SessionStatus
from models.clinical.case_minicex_config import CaseMiniCEXConfigRef, MiniCEXTimingPolicy
from models.clinical.case_cbd_config import CaseCBDConfigRef, CBDTimingPolicy
from pymongo import IndexModel

class AssessmentContext(BaseModel):
    clinical_setting: str | None = None # Nơi thực hiện: ngoại trú, nội trú, cấp cứu hoặc mô phỏng.
    rotation_name: str | None = None# Vòng luân khoa của người học tại thời điểm lượng giá.
    focus_areas: list[str] = Field(default_factory=list)# Các nội dung tập trung đánh giá, ví dụ hỏi bệnh, khám, chẩn đoán.
    expected_duration_minutes: int | None = None# Thời lượng dự kiến của phần lượng giá.

class AssessmentDrafts(BaseModel):
    case_discussion: dict[str, str] = Field(default_factory=dict)
    case_presentation: dict[str, str] = Field(default_factory=dict)
    self_assessment: dict[str, str] = Field(default_factory=dict)

class ClinicalAssessmentSession(Document):
    code: Annotated[str, Indexed(unique=True)]
    assessment_type: AssessmentType
    learner_id: PydanticObjectId
    class_id: PydanticObjectId | None = None
    medical_record_id: PydanticObjectId
    medical_record_version: str
    rubric_id: PydanticObjectId
    rubric_version: str
    topic_codes: list[str] = Field(default_factory=list)
    case_cbd_config_ref: CaseCBDConfigRef | None = None
    current_question_index: int = Field(default=0, ge=0)
    case_minicex_config_ref: CaseMiniCEXConfigRef | None = None
    assessment_context: AssessmentContext | None = None
    status: SessionStatus = SessionStatus.DRAFT
    phase: AssessmentPhase = AssessmentPhase.PREPARATION
    step: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    cancelled_at: datetime | None = None
    cancellation_reason: str | None = None
    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    version: int = 1
    timing_policy: CBDTimingPolicy | MiniCEXTimingPolicy | None = None
    phase_expires_at: datetime | None = None
    drafts: AssessmentDrafts = Field(default_factory=AssessmentDrafts)
    draft_revision: int = 0
    presentation_timed_out: bool = False

    @field_validator("phase_expires_at", mode="before")
    @classmethod
    def normalize_deadline_utc(cls, value):
        if isinstance(value, datetime) and value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value

    class Settings:
        name = "clinical_assessment_sessions"
        indexes = [IndexModel([("assessment_type", 1), ("status", 1), ("phase_expires_at", 1)])]
