from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field

from models.enums import QuestionType, ResultStatus, StationType


class TheoryResultItem(BaseModel):
    ref_id: PydanticObjectId
    answer_text: Optional[str] = None
    is_correct: Optional[bool] = None
    score: Optional[float] = None
    feedback: Optional[str] = None


class BaseResult(Document):
    attempt_id: PydanticObjectId
    session_id: PydanticObjectId

    status: ResultStatus = ResultStatus.PENDING
    graded_at: Optional[datetime] = None
    station_type: StationType

    class Settings:
        name = "OSCE_results"
        is_root = True
        indexes = [
            pymongo.IndexModel([("attempt_id", 1)], unique=True),
            pymongo.IndexModel([("session_id", 1)]),
        ]


class TheoryResult(BaseResult):
    station_type: Literal[StationType.THEORY] = StationType.THEORY
    items: List[TheoryResultItem] = Field(default_factory=list)


class InterviewResultItem(BaseModel):
    ref_id: PydanticObjectId
    awarded_score: Optional[float] = None
    feedback: Optional[str] = None


class InterviewResult(BaseResult):
    station_type: Literal[StationType.PATIENT_INTERVIEW] = StationType.PATIENT_INTERVIEW
    items: List[InterviewResultItem] = Field(default_factory=list)
    awarded_score: Optional[float] = None
    max_score: float
    feedback: Optional[str] = None


class VideoCheckpointResultItem(BaseModel):
    ref_id: PydanticObjectId
    question_type: QuestionType
    selected_options: Optional[List[str]] = None
    answer_text: Optional[str] = None
    is_correct: Optional[bool] = None
    score: Optional[float] = None
    feedback: Optional[str] = None


class VideoCheckpointResult(BaseResult):
    station_type: Literal[StationType.VIDEO_CHECKPOINT] = StationType.VIDEO_CHECKPOINT
    items: List[VideoCheckpointResultItem] = Field(default_factory=list)
