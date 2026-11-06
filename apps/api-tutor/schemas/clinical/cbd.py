from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator
from models.clinical.medical_record import HPI, PatientInfo, PhysicalExamination, Investigation, VitalSignMeasurement
from schemas.clinical.assessment_session import CASessionDetailResponse
from schemas.clinical.assessment_timing import AssessmentDraftRequest, AssessmentDraftResponse as CBDDraftResponse

class CBDStartRequest(BaseModel):
    expected_version: int = Field(ge=1)

class CBDCasePresentation(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    case_summary: str = Field(
        min_length=1, max_length=10000, title="Tóm tắt ca bệnh và các vấn đề chính",
        description="Tóm tắt những dữ kiện nổi bật, xác định các vấn đề lâm sàng cần giải quyết theo thứ tự ưu tiên.",
    )
    diagnostic_reasoning: str = Field(
        min_length=1, max_length=10000, title="Chẩn đoán và biện luận",
        description="Nêu chẩn đoán, chẩn đoán phân biệt; phân tích bằng chứng ủng hộ, phản bác và mức độ chắc chắn.",
    )
    investigation_assessment: str = Field(
        min_length=1, max_length=10000, title="Đánh giá cận lâm sàng",
        description="Diễn giải những kết quả quan trọng. Nêu thăm dò cần bổ sung (nếu có), mục đích và tác động đến quyết định.",
    )
    management_plan: str = Field(
        min_length=1, max_length=10000, title="Hướng xử trí và kế hoạch điều trị",
        description="Trình bày kế hoạch theo dõi, nguy cơ biến chứng, tiêu chí đánh giá và điều kiện thay đổi xử trí.",
    )
    follow_up_prognosis: str = Field(
        min_length=1, max_length=10000, title="Theo dõi và tiên lượng",
        description="Trình bày kế hoạch theo dõi, nguy cơ biến chứng, tiêu chí đánh giá và điều kiện thay đổi xử trí.",
    )
    discussion_points: str = Field(
        min_length=1, max_length=10000, title="Những vấn đề cần thảo luận thêm",
        description="Nêu điểm chưa chắc chắn, giới hạn trong nhận định hoặc quyết định cần xin ý kiến chuyên gia.",
    )

class CBDCasePresentationRequest(CBDStartRequest):
    expected_draft_revision: int = Field(ge=0)
    presentation: CBDCasePresentation

class CBDDraftRequest(AssessmentDraftRequest):
    key: Literal["case_presentation"] = "case_presentation"

    @model_validator(mode="after")
    def validate_values(self):
        if set(self.values) - set(CBDCasePresentation.model_fields) or any(
            len(value) > 10000 for value in self.values.values()
        ):
            raise ValueError("Invalid draft fields or content exceeds 10000 characters")
        return self

class CBDVitalSignResponse(VitalSignMeasurement):
    critical: bool = Field(default=False, exclude=True)

class CBDVitalSignsResponse(BaseModel):
    measurements: list[CBDVitalSignResponse] = Field(default_factory=list)

class CBDPhysicalExaminationResponse(PhysicalExamination):
    critical: bool = Field(default=False, exclude=True)

class CBDInvestigationResponse(Investigation):
    interpretation: str | None = Field(default=None, exclude=True)
    available_on_request: bool = Field(default=True, exclude=True)

class CBDObjectiveFindingResponse(BaseModel):
    vital_signs: CBDVitalSignsResponse | None = None
    physical_examination: list[CBDPhysicalExaminationResponse] = Field(default_factory=list)
    investigations: list[CBDInvestigationResponse] = Field(default_factory=list)

class CBDClinicalExaminationResponse(BaseModel):
    subjective_symptoms: list[str] = Field(default_factory=list)
    constitutional_symptoms: list[str] = Field(default_factory=list)
    objective_finding: CBDObjectiveFindingResponse

class CBDCaseResponse(BaseModel):
    patient_info: PatientInfo
    hpi: HPI
    clinical_examination: CBDClinicalExaminationResponse

class CBDStartResponse(BaseModel):
    session: CASessionDetailResponse
    case: CBDCaseResponse
