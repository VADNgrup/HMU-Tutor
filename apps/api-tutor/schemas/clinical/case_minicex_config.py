from datetime import datetime
from typing import Literal
from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, model_validator
from models.clinical.case_minicex_config import CaseAction, CaseObservation, CaseGradingReference, MiniCEXTimingPolicy

ConfigStatus = Literal["DRAFT", "PUBLISHED", "ARCHIVED"]


class CaseMiniCEXConfigContent(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1)
    medical_record_id: PydanticObjectId
    medical_record_version: str = Field(min_length=1)
    rubric_id: PydanticObjectId
    rubric_version: str = Field(min_length=1)
    difficulty_level: str = "Medium"
    topic_codes: list[str] = Field(default_factory=list)
    timing: MiniCEXTimingPolicy = Field(default_factory=MiniCEXTimingPolicy)
    actions: list[CaseAction] = Field(default_factory=list)
    grading_reference: CaseGradingReference = Field(default_factory=CaseGradingReference)
    observations: list[CaseObservation] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_codes(self):
        for codes in (self.topic_codes, [item.code for item in self.observations], [item.action_code for item in self.actions]):
            if len(codes) != len(set(codes)) or any(not code.strip() for code in codes):
                raise ValueError("Config codes must be non-blank and unique")
        if any(not set(item.topic_codes) <= set(self.topic_codes) for item in self.observations):
            raise ValueError("Observation topics must belong to the case config")
        return self


class CaseMiniCEXConfigCreateRequest(CaseMiniCEXConfigContent):
    code: str = Field(min_length=1)
    version: int = Field(default=1, ge=1)


class CaseMiniCEXConfigReplaceRequest(CaseMiniCEXConfigContent):
    pass


class CaseMiniCEXConfigStatusRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: ConfigStatus


class CaseMiniCEXConfigResponse(CaseMiniCEXConfigContent):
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


class CaseMiniCEXConfigListResponse(BaseModel):
    items: list[CaseMiniCEXConfigResponse]
    total: int
    offset: int
    limit: int
