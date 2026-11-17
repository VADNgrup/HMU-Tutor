from models.learning_irt import ContentStatus
from models.learning_irt import IRTItem
from datetime import datetime, timezone
from math import isfinite
from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from models.theory_test.question import Difficulty, MCQOption, QuestionContent, QuestionType
from models.theory_test.session import GradingStatus, SessionStatus, TestSnapshot, UserAnswer
from models.theory_test.test import TestItem
from models.training.competency_framework import CompetencyRef

class QuestionCreateRequest(BaseModel):
    difficulty: Difficulty = Difficulty.MEDIUM
    irt: IRTItem | None = None
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    code: str = Field(min_length=1, max_length=100)
    topic_codes: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    content: QuestionContent
    is_active: bool = Field(default=True, strict=True)

class QuestionReplaceRequest(QuestionCreateRequest):
    expected_version: int = Field(ge=1)

class QuestionResponse(QuestionCreateRequest):
    status: ContentStatus
    model_config = ConfigDict(from_attributes=True)

    id: PydanticObjectId
    version: int
    created_at: datetime
    updated_at: datetime

class TestQuestionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_id: PydanticObjectId
    max_score: float = Field(default=1, gt=0, le=100, allow_inf_nan=False)

class TestCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    code: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=300)
    topic_code: str = Field(min_length=1, max_length=100)
    topic_name: str = Field(min_length=1, max_length=300)
    questions: list[TestQuestionRequest] = Field(min_length=1, max_length=50)
    time_limit_seconds: int | None = Field(default=None, ge=60, le=3600)
    is_active: bool = Field(default=True, strict=True)

    @model_validator(mode="after")
    def validate_questions(self):
        ids = [item.question_id for item in self.questions]
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate question in test")
        return self

class TestReplaceRequest(TestCreateRequest):
    expected_version: int = Field(ge=1)

class TestAdminResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: PydanticObjectId
    code: str
    title: str
    topic_code: str
    topic_name: str
    questions: list[TestItem]
    time_limit_seconds: int | None
    is_active: bool
    version: int
    created_at: datetime
    updated_at: datetime

class TestSummaryResponse(BaseModel):
    id: PydanticObjectId
    code: str
    title: str
    topic_code: str
    topic_name: str
    version: int
    time_limit_seconds: int | None
    total_questions: int
    mcq_count: int
    sa_count: int
    total_max_score: float

class AnswerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    item_id: str
    user_answer: UserAnswer

class SaveAnswersRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    expected_version: int = Field(ge=1)
    answers: list[AnswerRequest] = Field(default_factory=list, max_length=50)

    @model_validator(mode="after")
    def validate_answers(self):
        ids = [answer.item_id for answer in self.answers]
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate item_id")
        return self

class SessionItemResponse(BaseModel):
    difficulty: Difficulty = Difficulty.MEDIUM
    selection_topic_code: str | None = None
    item_id: str
    question_id: PydanticObjectId
    question_seq: int
    topic_codes: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    type: QuestionType
    stem: str
    image_url: str | None = None
    options: list[MCQOption] | None
    max_score: float
    user_answer: UserAnswer
    answered_at: datetime | None
    grading_status: GradingStatus
    score: float | None
    level: int | None = Field(default=None, ge=1, le=4)
    similarity: float | None = None

    @field_validator("answered_at")
    @classmethod
    def normalize_datetime(cls, value):
        return value.replace(tzinfo=timezone.utc) if value and value.tzinfo is None else value

class SessionSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: PydanticObjectId
    test_id: PydanticObjectId
    test_version: int
    test_snapshot: TestSnapshot
    status: SessionStatus
    grading_status: GradingStatus
    mcq_score: float | None
    mcq_max_score: float
    started_at: datetime
    expires_at: datetime | None
    submitted_at: datetime | None
    graded_at: datetime | None
    version: int

    @field_validator("started_at", "expires_at", "submitted_at", "graded_at")
    @classmethod
    def normalize_datetime(cls, value):
        return value.replace(tzinfo=timezone.utc) if value and value.tzinfo is None else value

class SessionResponse(SessionSummaryResponse):
    items: list[SessionItemResponse]

class QuestionListResponse(BaseModel):
    items: list[QuestionResponse]
    total: int
    offset: int
    limit: int

class TestAdminListResponse(BaseModel):
    items: list[TestAdminResponse]
    total: int
    offset: int
    limit: int

class TestListResponse(BaseModel):
    items: list[TestSummaryResponse]
    total: int
    offset: int
    limit: int

class SessionListResponse(BaseModel):
    items: list[SessionSummaryResponse]
    total: int
    offset: int
    limit: int
