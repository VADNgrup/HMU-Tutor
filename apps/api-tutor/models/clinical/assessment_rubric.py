from models.learning_irt import ContentStatus, IRTItem
from pydantic import BaseModel, Field
from beanie import Document, PydanticObjectId
from pymongo import IndexModel
from models.training.competency_framework import CompetencyRef
from datetime import datetime, timezone
from models.clinical.enums import InteractionType, AssessmentType

class PerformanceLevel(BaseModel):
    level: int = Field(ge=1)           # Mức 1–4
    label: str                         # Không đạt/Ranh giới/Đạt/Xuất sắc
    descriptor: str                    # Mô tả hành vi


class EvidenceRequirement(BaseModel):  # new
    requirement_code: str               # Mã yêu cầu bằng chứng ổn định
    evidence_type: InteractionType     # Loại tương tác cần quan sát
    description: str                   # Bằng chứng mong đợi
    required: bool = True              # Có bắt buộc không


class AssessmentCriterion(BaseModel):
    criterion_code: str                # Mã tiêu chí
    name: str                          # Tên tiêu chí
    description: str                   # Mô tả chung
    weight: float                      # Trọng số
    is_required: bool = True           # Tiêu chí bắt buộc #new
    is_global: bool = False            # Đánh giá tổng thể #new
    assessable_in_text: bool = True    # Có chấm được qua text không #new
    question_addressable: bool = False # Có được hỏi trực tiếp để bổ sung bằng chứng không
    irt: IRTItem | None = None
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    focus_areas: list[str] = Field(default_factory=list)
    evidence_requirements: list[EvidenceRequirement] = Field(default_factory=list) #new
    levels: list[PerformanceLevel] = Field(default_factory=list)


class ClinicalAssessmentRubric(Document):
    status: ContentStatus = "DRAFT"
    code: str
    bank_revision: int = 0
    is_used: bool = False
    name: str                                   # Tên bộ rubric
    assessment_type: AssessmentType             # Mini-CEX/CBD/DOPS
    description: str                            # Mô tả
    version: str                                # Phiên bản
    is_active: bool = True                      # Đang áp dụng
    criterias: list[AssessmentCriterion] = Field(default_factory=list)
    created_by: PydanticObjectId | None = None  # Người tạo #new
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "clinical_assessment_rubrics"
        indexes = [IndexModel([("code", 1), ("version", 1)], unique=True)]
