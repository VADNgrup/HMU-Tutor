from typing import Any, Dict, List, Literal, Optional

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
    video_position_seconds: Optional[float] = Field(default=None, ge=0, allow_inf_nan=False)


class VideoCheckpointRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    attempt_id: PydanticObjectId


class CloseVideoCheckpointRequest(VideoCheckpointRequest):
    action: Literal["SUBMIT", "SKIP", "TIMEOUT"]
    answer_text: str = ""


class StartTimerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    attempt_id: Optional[PydanticObjectId] = None
