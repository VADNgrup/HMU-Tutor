from pydantic import BaseModel, Field
from pymongo import IndexModel
from typing import Annotated
from beanie import Indexed, Document, PydanticObjectId
from datetime import datetime, timezone
from models.clinical.enums import CriterionLevelStatus, AssessmentType, ResultStatus
from models.clinical.case_cbd_config import CaseCBDConfigRef
from models.clinical.case_minicex_config import CaseMiniCEXConfigRef
from models.training.competency_framework import CompetencyRef
from models.learning_irt import IRTItem

class CriterionLevel(BaseModel):
    irt: IRTItem | None = None
    criterion_code: str
    topic_codes: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    is_global: bool = False
    criterion_name: str
    weight: float
    status: CriterionLevelStatus = CriterionLevelStatus.ASSESSED
    level: int | None = None
    comment: str | None = None
    interaction_ids: list[PydanticObjectId] = Field(default_factory=list)

class CaseObservationScore(CriterionLevel):
    observation_code: str

class LearnerSelfAssessment(BaseModel):
    performed_well: str | None = None # Những nội dung BSNT tự nhận thấy đã thực hiện tốt.
    needs_improvement: str | None = None # Những nội dung BSNT tự nhận thấy cần cải thiện.
    submitted_at: datetime | None = None # Thời điểm nộp phần tự đánh giá.

class LearnerFeedback(BaseModel):
    comment: str
    time: datetime

class AssessmentFeedback(BaseModel):
    overall_comment: str | None = None       # Nhận xét chung
    strengths: list[str] = Field(default_factory=list) # Điểm tốt
    areas_for_improvement: list[str] = Field(default_factory=list) # Điểm cần cải thiện

class AssessmentRevision(BaseModel):
    reviewer_id: PydanticObjectId
    criterion_code: str
    previous_level: int | None = None
    previous_comment: str | None = None
    level: int
    detail: str | None = None
    reviewed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ClinicalAssessmentResult(Document):
    session_id: Annotated[PydanticObjectId, Indexed(unique=True)]
    learner_id: PydanticObjectId
    assessment_type: AssessmentType
    medical_record_id: PydanticObjectId
    medical_record_version: str
    rubric_id: PydanticObjectId
    rubric_version: str
    case_cbd_config_ref: CaseCBDConfigRef | None = None
    case_minicex_config_ref: CaseMiniCEXConfigRef | None = None
    status: ResultStatus = ResultStatus.DRAFT
    criterion_levels: list[CriterionLevel] = Field(default_factory=list)
    observation_scores: list[CaseObservationScore] = Field(default_factory=list)
    topic_codes: list[str] = Field(default_factory=list)
    revisions: list[AssessmentRevision] = Field(default_factory=list)
    learner_self_assessment: LearnerSelfAssessment | None = None
    feedback: AssessmentFeedback | None = None
    action_plan: str | None = None
    learnerfeedback: LearnerFeedback | None = None
    created_at: datetime
    updated_at: datetime
    finalized_at: datetime | None = None
    learning_profile_updated_at: datetime | None = None
    learning_profile_last_attempt_at: datetime | None = None
    version: int = 1

    class Settings:
        name = "clinical_assessment_results"
        indexes = [IndexModel([("status", 1), ("learning_profile_updated_at", 1), ("learning_profile_last_attempt_at", 1), ("_id", 1)])]
