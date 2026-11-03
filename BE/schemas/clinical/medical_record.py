from datetime import datetime
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from core.objectid import validate_object_id
from models.clinical.guideline import GuidelineRef
from models.clinical.medical_record import CBDTimingPolicy, MiniCEXTimingPolicy, VitalSigns

# ---------------------------------------------------------------------
# Embedded payloads
# ---------------------------------------------------------------------

class PatientInfoPayload(BaseModel):
    display_name: str
    age: int = Field(ge=0, le=130)
    sex: str
    occupation: str | None = None
    general_description: str | None = None
    time_admission: datetime | None = None

class HPIPayload(BaseModel):
    chief_complaint: str
    present_illness: str

    past_medical_history: str | None = None
    medication_history: str | None = None
    allergy_history: str | None = None
    family_history: str | None = None
    social_history: str | None = None

    concerns: list[str] = Field(default_factory=list)
    expectations: list[str] = Field(default_factory=list)

class VitalSignsPayload(VitalSigns):
    pass


class PhysicalExaminationPayload(BaseModel):
    action_code: str | None = Field(default=None, min_length=1)
    qualifiers: dict[str, str] = Field(default_factory=dict)
    system: str
    examination: str
    finding: str
    critical: bool = False


class InvestigationPayload(BaseModel):
    action_code: str | None = Field(default=None, min_length=1)
    qualifiers: dict[str, str] = Field(default_factory=dict)
    name: str
    image_url: str | None = None
    result: str
    interpretation: str | None = None
    available_on_request: bool = True


class ObjectiveFindingPayload(BaseModel):
    vital_signs: VitalSignsPayload | None = None
    physical_examination: list[PhysicalExaminationPayload] = Field(default_factory=list)
    investigations: list[InvestigationPayload] = Field(default_factory=list)


class ClinicalExaminationPayload(BaseModel):
    subjective_symptoms: list[str] = Field(default_factory=list)
    constitutional_symptoms: list[str] = Field(default_factory=list)
    objective_finding: ObjectiveFindingPayload


class ClinicalCoursePayload(BaseModel):
    timestamp: datetime
    clinical_finding: str
    investigations: list[InvestigationPayload] = Field(default_factory=list)
    treatment: str | None = None
    outcome: str | None = None


class SyndromePayload(BaseModel):
    name: str
    symptoms: list[str] = Field(default_factory=list)


class CaseSummaryPayload(BaseModel):
    summary_text: str
    syndromes: list[SyndromePayload] = Field(default_factory=list)
    key_findings: list[str] = Field(default_factory=list)
    differential_diagnoses: list[str] = Field(default_factory=list)
    red_flags: list[str] = Field(default_factory=list)
    management_principles: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------
# Shared medical-record content
# MedicalRecord = MR 
# ---------------------------------------------------------------------

class MRContent(BaseModel):
    topic_codes: list[str] = Field(default_factory=list)

    mini_cex_timing: MiniCEXTimingPolicy = Field(default_factory=MiniCEXTimingPolicy)
    cbd_timing: CBDTimingPolicy = Field(default_factory=CBDTimingPolicy)
    guideline_refs: list[GuidelineRef] = Field(default_factory=list)
    title: str
    specialty: str
    difficulty_level: str
    is_active: bool = True

    patient_info: PatientInfoPayload
    hpi: HPIPayload
    clinical_examination: ClinicalExaminationPayload

    diagnosis: list[str] = Field(default_factory=list)
    prognosis: str | None = None
    clinical_course: list[ClinicalCoursePayload] = Field(default_factory=list)
    case_summary: CaseSummaryPayload | None = None

    @model_validator(mode="after")
    def validate_active_record(self):
        if self.is_active and self.case_summary is None:
            raise ValueError(
                "An active medical record must include case_summary"
            )
        return self


# ---------------------------------------------------------------------
# Requests
# ---------------------------------------------------------------------

class MRStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool = Field(strict=True)


class MRCreateRequest(MRContent):
    code: str
    version: str


class MRReplaceRequest(MRContent):
    """
    Thay toàn bộ nội dung editable của một phiên bản bệnh án.

    `code` và `version` không nằm trong request vì chúng định danh
    phiên bản hiện tại. Muốn tạo version mới thì dùng create endpoint.
    """


# ---------------------------------------------------------------------
# Responses
# ---------------------------------------------------------------------

class MRSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    title: str
    specialty: str
    difficulty_level: str
    version: str
    is_active: bool
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("id", mode="before")
    @classmethod
    def convert_id_to_str(cls, value):
        return str(value) if value is not None else value

class MRAdminDetailResponse(MRContent):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    version: str
    created_by: str
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("id", "created_by", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value):
        return str(value) if value is not None else value

class MRListResponse(BaseModel):
    items: list[MRSummaryResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
