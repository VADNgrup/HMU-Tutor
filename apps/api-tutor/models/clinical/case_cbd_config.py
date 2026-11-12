from datetime import datetime, timezone
from typing import Literal
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, model_validator
from pymongo import IndexModel
from models.theory_test.question import SAAnswerPoint
from math import isfinite
from models.clinical.case_criterion import CaseCriterion, CaseCriterionRequest, CaseCriteriaMixin


class CaseCBDConfigRef(BaseModel):
    config_id: PydanticObjectId
    version: int = Field(ge=1)


class CBDTimingPolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")
    case_discussion_seconds: int = Field(default=900, ge=60, le=14400, strict=True)
    self_assessment_seconds: int = Field(default=180, ge=60, le=14400, strict=True)


class CBDAdvancePolicy(BaseModel):
    model_config = ConfigDict(extra="forbid")
    min_questions_per_criterion: int = Field(default=2, ge=1, le=3)
    max_questions_per_criterion: int = Field(default=3, ge=1, le=6)
    max_total_questions: int = Field(default=10, ge=1, le=30)

    @model_validator(mode="after")
    def validate_limits(self):
        if self.min_questions_per_criterion > self.max_questions_per_criterion:
            raise ValueError("Minimum questions cannot exceed maximum")
        return self


class CBDQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    code: str = Field(min_length=1)
    prompt: str = Field(min_length=1, max_length=10000)
    difficulty_level: str = Field(default="Medium", min_length=1)
    reference_answer: str = Field(min_length=1, max_length=20000)
    answer_points: list[SAAnswerPoint] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_points(self):
        for point in self.answer_points:
            if (not point.description.strip() or not point.accepted_answer
                    or any(not answer.strip() for answer in point.accepted_answer)
                    or not isfinite(point.weight) or point.weight <= 0):
                raise ValueError("Answer points require descriptions, accepted answers and finite positive weights")
        return self


class CaseCBDCriterion(CaseCriterion):
    questions: list[CBDQuestion] | None = None


class CaseCBDCriterionRequest(CaseCriterionRequest):
    questions: list[CBDQuestion] | None = None


class BoundCBDQuestion(CBDQuestion):
    criterion_code: str


class CBDCriteriaMixin(CaseCriteriaMixin):
    @property
    def questions(self):
        return [BoundCBDQuestion(**item.model_dump(), criterion_code=criterion.criterion_code)
                for criterion in self.criterias for item in criterion.questions or []]


class ClinicalCaseCBDConfig(CBDCriteriaMixin, Document):
    code: str
    version: int = Field(default=1, ge=1)
    title: str
    medical_record_id: PydanticObjectId
    medical_record_version: str
    rubric_id: PydanticObjectId
    rubric_version: str
    mode: Literal["basic", "advance"] = "basic"
    advance_policy: CBDAdvancePolicy = Field(default_factory=CBDAdvancePolicy)
    timing: CBDTimingPolicy = Field(default_factory=CBDTimingPolicy)
    criterias: list[CaseCBDCriterion] = Field(default_factory=list)
    status: Literal["DRAFT", "PUBLISHED", "ARCHIVED"] = "DRAFT"
    bank_revision: int = 0
    is_used: bool = False
    created_by: PydanticObjectId
    approved_by: PydanticObjectId | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None
    approved_at: datetime | None = None

    class Settings:
        name = "clinical_case_cbd_config"
        indexes = [IndexModel([("code", 1), ("version", 1)], unique=True)]
