from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from models.clinical.guideline import (
    GuidelineSource, GuidelineItem, GuidelineAction, GuidelineDiagnosis,
)

GuidelineStatus = Literal["DRAFT", "PUBLISHED", "ARCHIVED"]

class GuidelineContent(BaseModel):
    title: str = Field(min_length=1)
    specialty: str = Field(min_length=1)
    source: GuidelineSource
    history_items: list[GuidelineItem] = Field(default_factory=list)
    actions: list[GuidelineAction] = Field(default_factory=list)
    diagnoses: list[GuidelineDiagnosis] = Field(default_factory=list)
    management_items: list[GuidelineItem] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_action_codes(self):
        codes = [action.action_code for action in self.actions]
        if any(not code.strip() for code in codes) or len(codes) != len(set(codes)):
            raise ValueError("Action codes must be non-empty and unique within a guideline")
        return self

class GuidelineCreateRequest(GuidelineContent):
    code: str = Field(min_length=1)
    revision: int = Field(default=1, ge=1)

class GuidelineReplaceRequest(GuidelineContent):
    pass

class GuidelineStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: GuidelineStatus

class GuidelineSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    code: str
    revision: int
    title: str
    specialty: str
    status: GuidelineStatus
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("id", mode="before")
    @classmethod
    def convert_id(cls, value):
        return str(value)

class GuidelineDetailResponse(GuidelineContent, GuidelineSummaryResponse):
    created_by: str
    approved_by: str | None = None
    approved_at: datetime | None = None

    @field_validator("created_by", "approved_by", mode="before")
    @classmethod
    def convert_user_ids(cls, value):
        return str(value) if value is not None else None

class GuidelineListResponse(BaseModel):
    items: list[GuidelineSummaryResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)


class GuidelineCopyRevisionResponse(BaseModel):
    guideline: GuidelineDetailResponse
    message: str
