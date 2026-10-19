from pydantic import BaseModel, Field
from typing import Annotated
from beanie import Indexed, Document, PydanticObjectId
from datetime import datetime, timezone
from models.clinical.enums import AssessmentType, AssessmentPhase, AssessmentMode, SessionStatus
from models.clinical.guideline import GuidelineRef

class AssessmentContext(BaseModel):
    clinical_setting: str | None = None # Nơi thực hiện: ngoại trú, nội trú, cấp cứu hoặc mô phỏng.
    rotation_name: str | None = None# Vòng luân khoa của người học tại thời điểm lượng giá.
    focus_areas: list[str] = Field(default_factory=list)# Các nội dung tập trung đánh giá, ví dụ hỏi bệnh, khám, chẩn đoán.
    expected_duration_minutes: int | None = None# Thời lượng dự kiến của phần lượng giá.

class ClinicalAssessmentSession(Document):
    code: Annotated[str, Indexed(unique=True)]
    assessment_type: AssessmentType
    assessment_mode: AssessmentMode = AssessmentMode.AI_SIMULATION
    learner_id: PydanticObjectId
    assessor_id: PydanticObjectId | None = None
    class_id: PydanticObjectId | None = None
    medical_record_id: PydanticObjectId
    medical_record_version: str
    rubric_id: PydanticObjectId
    rubric_version: str
    guideline_refs: list[GuidelineRef] = Field(default_factory=list)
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

    class Settings:
        name = "clinical_assessment_sessions"
