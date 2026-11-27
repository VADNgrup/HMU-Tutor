from datetime import datetime, timezone
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field
from pymongo import IndexModel
from models.theory_test.test import TestItem
from models.theory_test.session import SessionItem, SessionStatus

class EvidenceTarget(BaseModel):
    topic_code: str
    competency_code: str
    model_version: str
    min_evidence: int
    initial_count: int = 0

class AdaptiveConfig(BaseModel):
    topic_codes: list[str]
    max_questions: int = Field(ge=1, le=100)
    pool: list[TestItem] = Field(default_factory=list)
    evidence_targets: list[EvidenceTarget] = Field(default_factory=list)

class AdaptiveSession(Document):
    user_id: PydanticObjectId
    adaptive: AdaptiveConfig
    status: SessionStatus = SessionStatus.IN_PROGRESS
    items: list[SessionItem]
    mcq_score: float | None = None
    mcq_max_score: float
    started_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    submitted_at: datetime | None = None
    graded_at: datetime | None = None
    learning_profile_updated_at: datetime | None = None
    learning_profile_last_attempt_at: datetime | None = None
    version: int = 1
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "theory_test_adaptive_session"
        indexes = [
            IndexModel([("status", 1), ("learning_profile_updated_at", 1),
                        ("learning_profile_last_attempt_at", 1), ("_id", 1)]),
            IndexModel([("user_id", 1), ("started_at", -1), ("_id", -1)]),
            IndexModel([("user_id", 1)], unique=True,
                       partialFilterExpression={"status": "IN_PROGRESS"},
                       name="one_active_adaptive_session_per_user"),
        ]
