from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

class AssessmentDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    key: Literal["case_presentation", "self_assessment", "reflection"]
    values: dict[str, str]
    expected_revision: int = Field(ge=0)

class AssessmentDraftResponse(BaseModel):
    revision: int
    saved_at: datetime
