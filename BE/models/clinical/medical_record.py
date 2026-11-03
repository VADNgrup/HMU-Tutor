from pydantic import BaseModel, ConfigDict, Field
from beanie import Document, PydanticObjectId
from pymongo import IndexModel
from datetime import datetime, timezone
from models.clinical.guideline import GuidelineRef

class PatientInfo(BaseModel):
    display_name: str                    # Tên giả định/đã ẩn danh
    age: int                             # Tuổi bệnh nhân
    sex: str                             # Giới tính
    occupation: str | None = None        # Nghề nghiệp
    general_description: str | None = None  # Mô tả chung
    time_admission: datetime | None = None # Thời gian nhập viện (tiếp nhận)

class HPI(BaseModel):                    # History of Patient Illness (Bệnh sử)
    chief_complaint: str                 # Lý do đến khám
    present_illness: str                 # Bệnh sử hiện tại
    past_medical_history: str | None = None  # Tiền sử bệnh
    medication_history: str | None = None    # Thuốc đang dùng
    allergy_history: str | None = None       # Tiền sử dị ứng
    family_history: str | None = None        # Tiền sử gia đình
    social_history: str | None = None        # Hút thuốc, rượu, nghề nghiệp
    concerns: list[str] = Field(default_factory=list) # Những điều bệnh nhân đang lo lắng # Dùng để đánh giá khả năng khai thác ICE và giao tiếp.
    expectations: list[str] = Field(default_factory=list) # Mong muốn của bệnh nhân đối với lần khám hoặc điều trị.

class VitalSignMeasurement(BaseModel):
    action_code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    value: float | str
    unit: str | None = None
    context: str | None = None
    qualifiers: dict[str, str] = Field(default_factory=dict)
    critical: bool = False

class VitalSigns(BaseModel):
    model_config = ConfigDict(extra="forbid")
    measurements: list[VitalSignMeasurement] = Field(default_factory=list)

class PhysicalExamination(BaseModel):    # Khám thực thể
    action_code: str | None = Field(default=None, min_length=1)
    qualifiers: dict[str, str] = Field(default_factory=dict)
    system: str                          # Hệ cơ quan
    examination: str                     # Thao tác khám
    finding: str                         # Kết quả được trả về
    critical: bool = False               # Phát hiện quan trọng

class Investigation(BaseModel):          # Cận lâm sàng
    action_code: str | None = Field(default=None, min_length=1)
    qualifiers: dict[str, str] = Field(default_factory=dict)
    name: str                            # Tên xét nghiệm/cận lâm sàng
    image_url: str | None = None
    result: str                          # Kết quả
    interpretation: str | None = None    # Diễn giải dành cho assessor
    available_on_request: bool = True    # Chỉ hiện khi BSNT yêu cầu

class ObjectiveFinding(BaseModel):
    vital_signs: VitalSigns | None = None # Các dấu hiệu tại thời điểm tiếp nhận.
    physical_examination: list[PhysicalExamination] = Field(default_factory=list)
    investigations: list[Investigation] = Field(default_factory=list)

class ClinicalExamination(BaseModel):
    subjective_symptoms: list[str] = Field(default_factory=list)
    constitutional_symptoms: list[str] = Field(default_factory=list)
    objective_finding: ObjectiveFinding

class ClinicalCourse(BaseModel):
    timestamp: datetime 
    clinical_finding: str                                               # Tình trạng lâm sàng tại thời điểm này.
    investigations: list[Investigation] = Field(default_factory=list)   # Các kết quả cận lâm sàng tại mốc thời gian này.
    treatment: str | None = None                                        # Hướng điều trị đã thực hiện.
    outcome: str | None = None                                          # Kết quả sau xử trí nếu có.

class Syndrome(BaseModel):
    name: str
    symptoms: list[str] = Field(default_factory=list)  # Các triệu chứng.

class CaseSummary(BaseModel):
    summary_text: str
    syndromes: list[Syndrome] = Field(default_factory=list)         
    key_findings: list[str] = Field(default_factory=list)           # Các phát hiện quan trọng learner nên nhận ra hoặc khai thác được.
    differential_diagnoses: list[str] = Field(default_factory=list) # Các chẩn đoán phân biệt hợp lý được chấp nhận.
    red_flags: list[str] = Field(default_factory=list)              # Dấu hiệu cảnh báo hoặc tình trạng nguy hiểm không được bỏ sót.
    management_principles: list[str] = Field(default_factory=list)  # Các nguyên tắc xử trí.

class AssessmentTimingPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    case_presentation_seconds: int = Field(default=420, ge=60, le=14400, strict=True)
    self_assessment_seconds: int = Field(default=180, ge=60, le=14400, strict=True)
    reflection_seconds: int = Field(default=180, ge=60, le=14400, strict=True)

class MiniCEXTimingPolicy(AssessmentTimingPolicy):
    clinical_encounter_seconds: int = Field(default=900, ge=60, le=14400, strict=True)

class CBDTimingPolicy(AssessmentTimingPolicy):
    pass

class ClinicalMedicalRecord(Document):
    code: str
    mini_cex_timing: MiniCEXTimingPolicy = Field(default_factory=MiniCEXTimingPolicy)
    cbd_timing: CBDTimingPolicy = Field(default_factory=CBDTimingPolicy)
    guideline_refs: list[GuidelineRef] = Field(default_factory=list)
    topic_codes: list[str] = Field(default_factory=list)
    bank_revision: int = 0
    is_used: bool = False
    title: str
    specialty: str                                      # Chuyên khoa chính.
    difficulty_level: str
    version: str 
    is_active: bool = True
    patient_info: PatientInfo
    hpi: HPI
    clinical_examination: ClinicalExamination
    diagnosis: list[str] = Field(default_factory=list)  # Chẩn đoán
    prognosis: str | None = None                        #Tiên lượng 
    clinical_course: list[ClinicalCourse] = Field(default_factory=list)
    case_summary: CaseSummary | None = None
    created_by: PydanticObjectId                        # Người tạo bệnh án.
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    class Settings:
        name = "clinical_medical_records"
        indexes = [IndexModel([("code", 1), ("version", 1)], unique=True)]
