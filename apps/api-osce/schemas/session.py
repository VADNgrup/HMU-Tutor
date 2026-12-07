from typing import Any, Dict, List, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field


class StartSessionRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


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
