from datetime import datetime, timezone
from enum import Enum
from beanie import Document, PydanticObjectId
from pydantic import BaseModel,  Field
from pymongo import IndexModel
from models.theory_test.test import TestItem

class SessionStatus(str, Enum):
    IN_PROGRESS = "IN_PROGRESS"
    SUBMITTED = "SUBMITTED"

class GradingStatus(str, Enum):
    NOT_GRADED = "NOT_GRADED"
    PENDING = "PENDING"
    GRADED = "GRADED"

class UserAnswer(BaseModel):
    mcq_selected: str | None = Field(default=None, max_length=20)
    sa_text: str | None = Field(default=None, max_length=10000)

class SessionItem(TestItem):
    item_id: str
    question_seq: int
    user_answer: UserAnswer = Field(default_factory=UserAnswer)
    answered_at: datetime | None = None
    grading_status: GradingStatus = GradingStatus.NOT_GRADED
    score: float | None = None
    level: int | None = Field(default=None, ge=1, le=4)
    similarity: float | None = None

class TestSnapshot(BaseModel):
    title: str
    topic_code: str
    topic_name: str
    time_limit_seconds: int | None = None

class TheoryTestSession(Document):
    user_id: PydanticObjectId
    test_id: PydanticObjectId
    test_version: int
    test_snapshot: TestSnapshot
    status: SessionStatus = SessionStatus.IN_PROGRESS
    grading_status: GradingStatus = GradingStatus.NOT_GRADED
    items: list[SessionItem]
    mcq_score: float | None = None
    mcq_max_score: float
    total_max_score: float
    total_score: float | None = None
    started_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    expires_at: datetime | None = None
    submitted_at: datetime | None = None
    graded_at: datetime | None = None
    learning_profile_updated_at: datetime | None = None
    learning_profile_last_attempt_at: datetime | None = None
    version: int = 1
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "theory_test_sessions"
        indexes = [
            IndexModel([("status", 1), ("learning_profile_updated_at", 1), ("learning_profile_last_attempt_at", 1), ("_id", 1)]),
            IndexModel([("user_id", 1), ("created_at", -1), ("_id", -1)]),
            IndexModel([("status", 1), ("expires_at", 1)]),
            IndexModel(
                [("user_id", 1)], unique=True,
                partialFilterExpression={"status": "IN_PROGRESS"},
                name="one_active_theory_session_per_user",
            ),
        ]
