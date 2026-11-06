from pydantic import BaseModel, Field
from pymongo import IndexModel
from typing import Annotated
from beanie import Indexed, Document, PydanticObjectId
from datetime import datetime, timezone
from models.clinical.enums import CriterionScoreStatus, AssessmentType, ResultStatus
from models.clinical.case_minicex_config import CaseMiniCEXConfigRef
from models.training.competency_framework import CompetencyRef

class CriterionScore(BaseModel):
    criterion_code: str
    topic_codes: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    max_score: float | None = None
    is_global: bool = False
    criterion_name: str
    weight: float
    status: CriterionScoreStatus = CriterionScoreStatus.ASSESSED
    level: int | None = None
    score: float | None = None
    comment: str | None = None
    interaction_ids: list[PydanticObjectId] = Field(default_factory=list)

class CaseObservationScore(CriterionScore):
    observation_code: str

class LearnerSelfAssessment(BaseModel):
    performed_well: str | None = None # Những nội dung BSNT tự nhận thấy đã thực hiện tốt.
    needs_improvement: str | None = None # Những nội dung BSNT tự nhận thấy cần cải thiện.
    missed_points: str | None = None # Những vấn đề BSNT cho rằng mình đã bỏ sót.
    would_change: str | None = None # Điều BSNT sẽ làm khác nếu gặp lại tình huống tương tự.
    submitted_at: datetime | None = None # Thời điểm nộp phần tự đánh giá.

class LearnerReflection(BaseModel):
    lessons_learned: str | None = None       # Điều học được
    performed_well: str | None = None        # Điều làm tốt
    needs_improvement: str | None = None     # Điều cần thay đổi
    submitted_at: datetime | None = None

class AssessmentFeedback(BaseModel):
    overall_comment: str | None = None       # Nhận xét chung
    strengths: list[str] = Field(default_factory=list) # Điểm tốt
    areas_for_improvement: list[str] = Field(default_factory=list) # Điểm cần cải thiện

class TeacherReview(BaseModel):
    reviewer_id: PydanticObjectId            
    comment: str | None = None        
    reviewed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ClinicalAssessmentResult(Document):
    session_id: Annotated[PydanticObjectId, Indexed(unique=True)]
    learner_id: PydanticObjectId
    assessor_id: PydanticObjectId | None = None
    assessment_type: AssessmentType
    medical_record_id: PydanticObjectId
    medical_record_version: str
    rubric_id: PydanticObjectId
    rubric_version: str
    case_minicex_config_ref: CaseMiniCEXConfigRef | None = None
    status: ResultStatus = ResultStatus.DRAFT
    criterion_scores: list[CriterionScore] = Field(default_factory=list)
    observation_scores: list[CaseObservationScore] = Field(default_factory=list)
    topic_codes: list[str] = Field(default_factory=list)
    final_score: float | None = None
    learner_self_assessment: LearnerSelfAssessment | None = None
    feedback: AssessmentFeedback | None = None
    action_plan: str | None = None
    learner_reflection: LearnerReflection | None = None
    teacher_review: TeacherReview | None = None
    teacher_satisfaction_score: int | None = None
    learner_satisfaction_score: int | None = None
    created_at: datetime
    updated_at: datetime
    finalized_at: datetime | None = None
    learning_profile_updated_at: datetime | None = None
    learning_profile_last_attempt_at: datetime | None = None
    version: int = 1

    class Settings:
        name = "clinical_assessment_results"
        indexes = [IndexModel([("status", 1), ("learning_profile_updated_at", 1), ("learning_profile_last_attempt_at", 1), ("_id", 1)])]
