from datetime import datetime
from enum import Enum
from pydantic import BaseModel, Field
from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType
from models.clinical.medical_record import VitalSigns

class PatientCaseView(BaseModel):
    display_name: str
    age: int
    sex: str
    occupation: str | None = None
    general_description: str | None = None
    time_admission: datetime | None = None
    chief_complaint: str
    present_illness: str
    past_medical_history: str | None = None
    medication_history: str | None = None
    allergy_history: str | None = None
    family_history: str | None = None
    social_history: str | None = None
    subjective_symptoms: list[str] = Field(default_factory=list)
    constitutional_symptoms: list[str] = Field(default_factory=list)
    concerns: list[str] = Field(default_factory=list)
    expectations: list[str] = Field(default_factory=list)

class VitalSignsView(VitalSigns):
    pass


class PhysicalExaminationView(BaseModel):
    action_code: str | None = None
    qualifiers: dict[str, str] = Field(default_factory=dict)
    system: str
    examination: str
    finding: str
    critical: bool = False

class InvestigationView(BaseModel):
    action_code: str | None = None
    qualifiers: dict[str, str] = Field(default_factory=dict)
    name: str
    image_url: str | None = None
    result: str
    interpretation: str | None = None
    available_on_request: bool = True

class ClinicalCourseView(BaseModel):
    timestamp: datetime
    clinical_finding: str
    investigations: list[InvestigationView] = Field(default_factory=list)
    treatment: str | None = None
    outcome: str | None = None

class SyndromeView(BaseModel):
    name: str
    symptoms: list[str] = Field(default_factory=list)

class CaseSummaryView(BaseModel):
    summary_text: str
    syndromes: list[SyndromeView] = Field(default_factory=list)
    key_findings: list[str] = Field(default_factory=list)
    differential_diagnoses: list[str] = Field(default_factory=list)
    red_flags: list[str] = Field(default_factory=list)
    management_principles: list[str] = Field(default_factory=list)

class InteractionTranscriptItem(BaseModel):
    sequence_number: int
    phase: AssessmentPhase
    source_type: InteractionActor
    interaction_type: InteractionType
    content: str
    criterion_codes: list[str] = Field(default_factory=list)

class ClinicalLookupStatus(str, Enum):
    MATCHED = "matched"
    NOT_FOUND = "not_found"
    AMBIGUOUS = "ambiguous"
    
class ClinicalLookupType(str, Enum):
    PHYSICAL_EXAM = "physical_exam"
    INVESTIGATION = "investigation"

class ClinicalLookupOutput(BaseModel):
    status: ClinicalLookupStatus
    content: str
    requested_term: str
    result_type: ClinicalLookupType
    matched_term: str | None = None

class AssessorCaseView(BaseModel):
    code: str
    title: str
    specialty: str
    difficulty_level: str
    version: str
    patient: PatientCaseView
    vital_signs: VitalSignsView | None = None
    physical_examinations: list[PhysicalExaminationView] = Field(default_factory=list)
    investigations: list[InvestigationView] = Field(default_factory=list)
    diagnoses: list[str] = Field(default_factory=list)
    prognosis: str | None = None
    clinical_course: list[ClinicalCourseView] = Field(default_factory=list)
    case_summary: CaseSummaryView | None = None

class GeneratedFeedback(BaseModel):
    overall_comment: str = Field(min_length=1)
    strengths: list[str] = Field(default_factory=list)
    areas_for_improvement: list[str] = Field(default_factory=list)

class FeedbackActionPlanOutput(BaseModel):
    feedback: GeneratedFeedback
    action_plan: str = Field(min_length=1)
