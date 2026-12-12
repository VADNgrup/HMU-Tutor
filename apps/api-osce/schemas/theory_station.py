from datetime import datetime
from typing import List, Literal, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, field_validator

from models.enums import AttemptStatus, ResultStatus, StationType
from schemas.media_asset import MediaAssetView


class TheoryQuestionIn(BaseModel):
    model_config = ConfigDict(populate_by_name=True, str_strip_whitespace=True, extra="forbid")

    id: Optional[PydanticObjectId] = Field(default=None, alias="_id")
    question_content: str = Field(min_length=1)
    explanation: Optional[str] = None
    media_asset_id: Optional[PydanticObjectId] = None
    accepted_answers: List[str] = Field(min_length=1)
    score: float = Field(gt=0, allow_inf_nan=False)

    @field_validator("accepted_answers")
    @classmethod
    def clean_answers(cls, answers: List[str]) -> List[str]:
        cleaned = [answer.strip() for answer in answers]
        if any(not answer for answer in cleaned):
            raise ValueError("accepted_answers cannot contain empty values")
        return cleaned


class TheoryStationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1)
    specialty_code: str = Field(min_length=1)
    time_limit: int = Field(gt=0)
    theory_questions: List[TheoryQuestionIn] = Field(default_factory=list)

    @field_validator("theory_questions")
    @classmethod
    def unique_question_ids(cls, questions: List[TheoryQuestionIn]) -> List[TheoryQuestionIn]:
        ids = [question.id for question in questions if question.id]
        if len(ids) != len(set(ids)):
            raise ValueError("question ids must be unique")
        return questions


class TheoryStationPut(TheoryStationCreate):
    pass

class TheoryQuestionExamView(BaseModel):
    id: PydanticObjectId
    question_content: str
    media_asset_id: Optional[PydanticObjectId] = None


class TheoryStationExamView(BaseModel):
    id: PydanticObjectId
    title: str
    time_limit: int
    questions: List[TheoryQuestionExamView]

class TheoryGradingItem(BaseModel):
    ref_id: PydanticObjectId
    question_content: str
    accepted_answers: List[str]
    max_score: float
    student_answer: Optional[str] = None


class TheoryGradingPayload(BaseModel):
    attempt_id: PydanticObjectId
    station_title: str
    items: List[TheoryGradingItem]


class TheoryResultItemView(BaseModel):
    ref_id: PydanticObjectId
    question_content: Optional[str] = None
    media_asset_id: Optional[PydanticObjectId] = None
    media: Optional[MediaAssetView] = None
    accepted_answers: Optional[List[str]] = None
    explanation: Optional[str] = None
    max_score: Optional[float] = None
    answer_text: Optional[str] = None
    is_correct: Optional[bool] = None
    score: Optional[float] = None
    feedback: Optional[str] = None


class TheoryResultView(BaseModel):
    station_type: Literal[StationType.THEORY] = StationType.THEORY
    attempt_id: PydanticObjectId
    station_id: PydanticObjectId
    index: int
    attempt_status: AttemptStatus
    graded_at: Optional[datetime] = None
    station_title: Optional[str] = None
    status: Optional[ResultStatus] = None
    total_score: Optional[float] = None
    max_score: Optional[float] = None
    items: List[TheoryResultItemView]
