from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator
from beanie import PydanticObjectId
from models.enums import StationType


class FixedPositionIn(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    id: str = Field(min_length=1)
    station_type: Optional[StationType] = None
    station_id: Optional[PydanticObjectId] = None
    time_limit_override: Optional[StrictInt] = Field(default=None, gt=0)


class ExamDefinition(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = ""
    specialty_code: Optional[str] = None
    instruction: str = ""
    positions: list[FixedPositionIn] = Field(default_factory=list)


class ExamCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    code: Optional[str] = Field(default=None, min_length=1)
    draft: ExamDefinition = Field(default_factory=ExamDefinition)


class ExamVersionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_edit_version: StrictInt = Field(ge=1)


class ExamUpdate(ExamVersionRequest):
    draft: ExamDefinition


class ExamStatusRequest(ExamVersionRequest):
    status: Literal["ACTIVE", "INACTIVE"]


class ExamPreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: Literal["DRAFT", "PUBLISHED"]
    expected_edit_version: Optional[StrictInt] = Field(default=None, ge=1)

    @model_validator(mode="after")
    def draft_needs_version(self):
        if self.source == "DRAFT" and self.expected_edit_version is None:
            raise ValueError("Nháp cần expected_edit_version.")
        return self
