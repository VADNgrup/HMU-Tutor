from datetime import datetime
from typing import Literal
from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, model_validator
from models.learning_irt import IRTItem
from models.training.competency_framework import CompetencyRef
from models.clinical.case_cbd_config import CaseCBDCriterion, CBDQuestion, CBDTimingPolicy, CBDAdvancePolicy

ConfigStatus = Literal["DRAFT", "PUBLISHED", "ARCHIVED"]


class CaseCBDCriterionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    criterion_code: str = Field(min_length=1)
    description: str | None = None
    questions: list[CBDQuestion] | None = None
    topic_codes: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    irt: IRTItem | None = None


class CaseCBDConfigContent(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1)
    medical_record_id: PydanticObjectId
    medical_record_version: str = Field(min_length=1)
    rubric_id: PydanticObjectId
    rubric_version: str = Field(min_length=1)
    mode: Literal["basic", "advance"] = "basic"
    advance_policy: CBDAdvancePolicy = Field(default_factory=CBDAdvancePolicy)
    timing: CBDTimingPolicy = Field(default_factory=CBDTimingPolicy)
    criterias: list[CaseCBDCriterionRequest] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_codes(self):
        for codes in ([item.criterion_code for item in self.criterias], [item.code for criterion in self.criterias for item in criterion.questions or []]):
            if len(codes) != len(set(codes)) or any(not code.strip() for code in codes):
                raise ValueError("Config codes must be non-blank and unique")
        return self


class CaseCBDConfigCreateRequest(CaseCBDConfigContent):
    code: str = Field(min_length=1)
    version: int = Field(default=1, ge=1)


class CaseCBDConfigReplaceRequest(CaseCBDConfigContent):
    pass


class CaseCBDConfigStatusRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: ConfigStatus


class CaseCBDConfigResponse(CaseCBDConfigContent):
    criterias: list[CaseCBDCriterion] = Field(default_factory=list)
    model_config = ConfigDict(from_attributes=True)
    id: PydanticObjectId
    code: str
    version: int
    status: ConfigStatus
    is_used: bool
    created_by: PydanticObjectId
    approved_by: PydanticObjectId | None = None
    approved_at: datetime | None = None
    created_at: datetime
    updated_at: datetime | None = None


class CaseCBDConfigListResponse(BaseModel):
    items: list[CaseCBDConfigResponse]
    total: int
    offset: int
    limit: int
