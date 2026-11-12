from datetime import datetime, timezone
from typing import Literal
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, model_validator
from pymongo import IndexModel
from models.clinical.assessment_rubric import PerformanceLevel
from models.clinical.case_criterion import CaseCriterion, CaseCriterionRequest, CaseCriteriaMixin

class MiniCEXTimingPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")
    clinical_encounter_seconds: int = Field(default=900, ge=60, le=14400, strict=True)
    case_presentation_seconds: int = Field(default=420, ge=60, le=14400, strict=True)
    self_assessment_seconds: int = Field(default=180, ge=60, le=14400, strict=True)

class CaseMiniCEXConfigRef(BaseModel):
    config_id: PydanticObjectId
    version: int = Field(ge=1)

class CaseAction(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    action_code: str = Field(min_length=1)
    type: Literal["PHYSICAL_EXAM", "VITAL_SIGN", "INVESTIGATION"]
    name: str = Field(min_length=1)
    aliases: list[str] = Field(default_factory=list)
    description: str = ""
    applicability: str | None = None
    qualifiers: dict[str, list[str]] = Field(default_factory=dict)

class CaseObservation(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    code: str = Field(min_length=1)
    description: str = Field(min_length=1)
    weight: float = Field(default=1, gt=0, allow_inf_nan=False)
    required_in_presentation: bool = False
    levels: list[PerformanceLevel] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_levels(self):
        levels = [item.level for item in self.levels]
        if len(levels) != len(set(levels)):
            raise ValueError("Observation levels must be unique")
        return self

class CaseGradingReference(BaseModel):
    model_config = ConfigDict(extra="forbid")
    key_findings: list[str] = Field(default_factory=list)
    differential_diagnoses: list[str] = Field(default_factory=list)
    red_flags: list[str] = Field(default_factory=list)
    management_principles: list[str] = Field(default_factory=list)


class CaseMiniCEXCriterion(CaseCriterion):
    observations: list[CaseObservation] | None = None


class CaseMiniCEXCriterionRequest(CaseCriterionRequest):
    observations: list[CaseObservation] | None = None


class BoundCaseObservation(CaseObservation):
    criterion_code: str


class MiniCEXCriteriaMixin(CaseCriteriaMixin):
    @property
    def observations(self):
        return [BoundCaseObservation(**item.model_dump(), criterion_code=criterion.criterion_code)
                for criterion in self.criterias for item in criterion.observations or []]

class ClinicalCaseMiniCEXConfig(MiniCEXCriteriaMixin, Document):
    code: str
    version: int = Field(default=1, ge=1)
    title: str
    medical_record_id: PydanticObjectId
    medical_record_version: str
    rubric_id: PydanticObjectId
    rubric_version: str
    difficulty_level: str = "Medium"
    timing: MiniCEXTimingPolicy = Field(default_factory=MiniCEXTimingPolicy)
    actions: list[CaseAction] = Field(default_factory=list)
    grading_reference: CaseGradingReference = Field(default_factory=CaseGradingReference)
    criterias: list[CaseMiniCEXCriterion] = Field(default_factory=list)
    status: Literal["DRAFT", "PUBLISHED", "ARCHIVED"] = "DRAFT"
    bank_revision: int = 0
    is_used: bool = False
    created_by: PydanticObjectId
    approved_by: PydanticObjectId | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None
    approved_at: datetime | None = None

    class Settings:
        name = "clinical_case_minicex_config"
        indexes = [IndexModel([("code", 1), ("version", 1)], unique=True)]
