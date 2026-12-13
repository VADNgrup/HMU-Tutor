from datetime import datetime
from typing import Any, List, Literal, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, field_validator

from models.enums import AttemptStatus, QuestionType, RecordStatus, ResultStatus, StationType


class VideoCheckpointItemIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True, str_strip_whitespace=True, extra="forbid")

    id: Optional[PydanticObjectId] = Field(default=None, alias="_id")
    timestamp_seconds: int = Field(ge=0)
    question_content: str = Field(min_length=1)
    question_type: QuestionType = QuestionType.SHORT_ANSWER
    accepted_answers: List[str] = Field(min_length=1)
    score: float = Field(gt=0, allow_inf_nan=False)
    time_limit_seconds: Optional[int] = Field(default=None, gt=0)
    explanation: Optional[str] = None

    @field_validator("accepted_answers")
    @classmethod
    def clean_answers(cls, answers: List[str]) -> List[str]:
        cleaned = [a.strip() for a in answers]
        if any(not a for a in cleaned):
            raise ValueError("accepted_answers cannot contain empty values")
        return cleaned


class VideoCheckpointStationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1)
    specialty_code: str = Field(min_length=1)
    time_limit: int = Field(gt=0)
    video_asset_id: PydanticObjectId
    video_duration_seconds: Optional[float] = Field(default=None, gt=0, allow_inf_nan=False)
    instruction: Optional[str] = None
    checkpoints: List[VideoCheckpointItemIn] = Field(default_factory=list)

    @field_validator("checkpoints")
    @classmethod
    def validate_checkpoints_order(cls, items: List[VideoCheckpointItemIn]) -> List[VideoCheckpointItemIn]:
        timestamps = [cp.timestamp_seconds for cp in items]
        ids = [cp.id for cp in items if cp.id]
        if len(ids) != len(set(ids)):
            raise ValueError("checkpoint ids must be unique")
        if timestamps != sorted(timestamps):
            raise ValueError("checkpoints must be sorted in ascending order of timestamp_seconds")
        return items


class VideoCheckpointStationPut(VideoCheckpointStationCreate):
    pass


class VideoCheckpointStationDetailView(BaseModel):
    id: PydanticObjectId
    specialty_code: Optional[str] = None
    status: RecordStatus
    title: str
    time_limit: int
    video_asset_id: PydanticObjectId
    video_duration_seconds: Optional[float] = None
    instruction: Optional[str] = None
    checkpoints: List[VideoCheckpointItemIn]
    max_score: float
    created_by: PydanticObjectId
    created_at: datetime
    updated_at: datetime


class VideoCheckpointItemGrade(BaseModel):
    ref_id: PydanticObjectId
    is_correct: bool
    score: float
    feedback: Optional[str] = None


class VideoCheckpointAttemptGrade(BaseModel):
    attempt_id: PydanticObjectId
    items: List[VideoCheckpointItemGrade]


class VideoCheckpointGradingPayload(BaseModel):
    attempt_id: PydanticObjectId
    station: Any
    raw_answers: dict


class VideoCheckpointItemExamView(BaseModel):
    id: PydanticObjectId
    timestamp_seconds: int
    question_content: str
    question_type: QuestionType = QuestionType.SHORT_ANSWER
    time_limit_seconds: Optional[int] = None


class VideoCheckpointStationExamView(BaseModel):
    id: PydanticObjectId
    title: str
    time_limit: int
    video_asset_id: PydanticObjectId
    video_url: str
    video_duration_seconds: Optional[float] = None
    instruction: Optional[str] = None
    checkpoints: List[VideoCheckpointItemExamView]


class VideoCheckpointResultItemView(BaseModel):
    ref_id: PydanticObjectId
    timestamp_seconds: int
    question_content: str
    question_type: QuestionType = QuestionType.SHORT_ANSWER
    answer_text: Optional[str] = None
    accepted_answers: Optional[List[str]] = None
    is_correct: Optional[bool] = None
    max_score: float
    score: Optional[float] = None
    explanation: Optional[str] = None
    feedback: Optional[str] = None


class VideoCheckpointResultView(BaseModel):
    station_type: Literal[StationType.VIDEO_CHECKPOINT] = StationType.VIDEO_CHECKPOINT
    attempt_id: PydanticObjectId
    station_id: PydanticObjectId
    index: int
    attempt_status: AttemptStatus
    graded_at: Optional[datetime] = None
    station_title: Optional[str] = None
    status: Optional[ResultStatus] = None
    total_score: Optional[float] = None
    max_score: Optional[float] = None
    items: List[VideoCheckpointResultItemView]
