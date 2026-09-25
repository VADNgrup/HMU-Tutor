from datetime import datetime
from enum import Enum
from pydantic import BaseModel, Field, field_validator, model_validator
from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType, CriterionScoreStatus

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

class VitalSignsView(BaseModel):
    pulse: float | None = None
    blood_pressure: str | None = None
    respiratory_rate: float | None = None
    temperature: float | None = None
    spo2: float | None = None
    oxygen_context: str | None = None

class PhysicalExaminationView(BaseModel):
    system: str
    examination: str
    finding: str
    critical: bool = False

class InvestigationView(BaseModel):
    name: str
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

class CoverageStatus(str, Enum):
    NONE = "NONE"
    PARTIAL = "PARTIAL"
    SUFFICIENT = "SUFFICIENT"

class MissingRequirement(BaseModel):
    requirement_code: str
    description: str
    required: bool = True

class CriterionEvidence(BaseModel):
    criterion_code: str
    sequence_numbers: list[int] = Field(default_factory=list)
    evidence_summary: str = ""
    coverage: CoverageStatus = CoverageStatus.NONE
    missing_requirements: list[MissingRequirement] = Field(default_factory=list)

class ReasoningAnalysis(BaseModel):
    evidences: list[CriterionEvidence] = Field(default_factory=list)
    critical_issue_detected: bool = False
    critical_issue: str | None = None
    critical_criterion_code: str | None = None

class AssessorQuestionTarget(BaseModel):
    criterion_code: str
    criterion_name: str
    requirement_code: str | None = None
    gap_description: str
    evidence_summary: str
    reason: str
    critical_issue: str | None = None

class AssessorQuestionDecision(BaseModel):
    should_ask: bool
    target: AssessorQuestionTarget | None = None
    reason: str
    normal_limit: int = 0
    hard_limit: int = 0
    questions_asked: int = 0

class CriterionEvaluationOutput(BaseModel):
    criterion_code: str
    status: CriterionScoreStatus
    level: int | None = None
    comment: str | None = None
    evidence_sequence_numbers: list[int] = Field(default_factory=list)

    @field_validator("criterion_code")
    @classmethod
    def validate_criterion_code(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("criterion_code must not be empty")
        return value

    @model_validator(mode="after")
    def validate_level(self):
        if self.status == CriterionScoreStatus.ASSESSED and self.level is None:
            raise ValueError("Assessed criterion requires level")

        if self.status == CriterionScoreStatus.ASSESSED:
            if not self.comment or not self.comment.strip():
                raise ValueError("Assessed criterion requires a comment")
            if not self.evidence_sequence_numbers:
                raise ValueError("Assessed criterion requires evidence")
        elif self.level is not None:
            raise ValueError("Unassessed criterion must not include level")

        return self

class HiddenEvaluationOutput(BaseModel):
    evaluations: list[CriterionEvaluationOutput] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_unique_criteria(self):
        codes = [item.criterion_code for item in self.evaluations]
        if len(codes) != len(set(codes)):
            raise ValueError("Evaluation contains duplicate criterion codes")
        return self

class GeneratedFeedback(BaseModel):
    overall_comment: str = Field(min_length=1)
    strengths: list[str] = Field(default_factory=list)
    areas_for_improvement: list[str] = Field(default_factory=list)

class FeedbackActionPlanOutput(BaseModel):
    feedback: GeneratedFeedback
    action_plan: str = Field(min_length=1)
