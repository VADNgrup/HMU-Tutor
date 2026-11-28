from typing import Any, Dict, List, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, field_validator

from models.enums import StationType


class StartSessionRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    specialty: str = Field(min_length=1)
    subject: Optional[str] = None
    station_type: StationType
    station_count: int = Field(ge=1)

    @field_validator("subject", mode="before")
    @classmethod
    def normalize_subject(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v if v else None
        return v


class AnswerItem(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    question_id: PydanticObjectId
    answer_text: str


class SubmitStationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    attempt_id: PydanticObjectId
    answers: List[AnswerItem] = Field(default_factory=list)
    telemetry: Optional[Dict[str, Any]] = None


class StartTimerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    attempt_id: Optional[PydanticObjectId] = None
