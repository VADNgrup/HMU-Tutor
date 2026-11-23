from datetime import datetime
from typing import Literal
from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field
from models.learning_irt import IRTItem
from models.clinical.case_cbd_config import CBDQuestion, CBDTimingPolicy

ConfigStatus = Literal["DRAFT", "PUBLISHED", "ARCHIVED"]


class CaseCBDConfigContent(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1)
    medical_record_id: PydanticObjectId
    medical_record_version: int = Field(ge=1)
    mode: Literal["basic", "advance"] = "basic"
    max_generate_question: int = Field(default=3, ge=1, strict=True)
    timing: CBDTimingPolicy = Field(default_factory=CBDTimingPolicy)
    skills: dict[str, IRTItem | None] = Field(default_factory=dict)
    questions: list[CBDQuestion] = Field(default_factory=list)



class CaseCBDConfigCreateRequest(CaseCBDConfigContent):
    code: str = Field(min_length=1)
    version: int = Field(default=1, ge=1)


class CaseCBDConfigReplaceRequest(CaseCBDConfigContent):
    pass


class CaseCBDConfigStatusRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: ConfigStatus


class CaseCBDConfigResponse(CaseCBDConfigContent):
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
