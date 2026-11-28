from pydantic import BaseModel, Field, field_validator
from typing import Annotated
from beanie import Indexed, Document, PydanticObjectId
from datetime import datetime, timezone
from models.clinical.enums import AssessmentType, AssessmentPhase, SessionStatus, PhaseOutcome
from models.clinical.case_minicex_config import CaseMiniCEXConfigRef, MiniCEXTimingPolicy
from models.clinical.case_cbd_config import CaseCBDConfigRef, CBDTimingPolicy
from pymongo import IndexModel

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
    medical_record_version: int
    case_cbd_config_ref: CaseCBDConfigRef | None = None
    current_question_index: int = Field(default=0, ge=0)
    current_question_code: str | None = None
    case_minicex_config_ref: CaseMiniCEXConfigRef | None = None
    status: SessionStatus = SessionStatus.DRAFT
    phase: AssessmentPhase = AssessmentPhase.PREPARATION
    step: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    created_by: PydanticObjectId
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    version: int = 1
    timing_policy: CBDTimingPolicy | MiniCEXTimingPolicy | None = None
    phase_expires_at: datetime | None = None
    drafts: AssessmentDrafts = Field(default_factory=AssessmentDrafts)
    draft_revision: int = 0
    phase_outcomes: dict[AssessmentPhase, PhaseOutcome] = Field(default_factory=dict)

    @field_validator("phase_expires_at", mode="before")
    @classmethod
    def normalize_deadline_utc(cls, value):
        if isinstance(value, datetime) and value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value

    class Settings:
        name = "clinical_assessment_sessions"
        indexes = [IndexModel([("assessment_type", 1), ("status", 1), ("phase_expires_at", 1)])]
