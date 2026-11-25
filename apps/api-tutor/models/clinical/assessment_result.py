from pydantic import BaseModel, Field
from pymongo import IndexModel
from typing import Annotated
from beanie import Indexed, Document, PydanticObjectId
from datetime import datetime
from models.clinical.enums import CompetencyAssessmentStatus, AssessmentType, ResultStatus
from models.clinical.case_cbd_config import CaseCBDConfigRef
from models.clinical.case_minicex_config import CaseMiniCEXConfigRef
from models.learning_irt import IRTItem

class CompetencyScore(BaseModel):
    code: str
    competency_code: str
    competency_name: str
    topic_code: str | None = None
    question_code: str | None = None
    observation_code: str | None = None
    irt: IRTItem | None = None
    status: CompetencyAssessmentStatus
    level: int | None = None
    comment: str | None = None
    interaction_ids: list[PydanticObjectId] = Field(default_factory=list)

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

class ClinicalAssessmentResult(Document):
    session_id: Annotated[PydanticObjectId, Indexed(unique=True)]
    learner_id: PydanticObjectId
    assessment_type: AssessmentType
    case_cbd_config_ref: CaseCBDConfigRef | None = None
    case_minicex_config_ref: CaseMiniCEXConfigRef | None = None
    status: ResultStatus = ResultStatus.DRAFT
    competency_scores: list[CompetencyScore] = Field(default_factory=list)
    cbd_form: dict | None = None
    minicex_form: dict | None = None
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
