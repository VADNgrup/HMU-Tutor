from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from models.osce_exam import ExamDefinition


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
