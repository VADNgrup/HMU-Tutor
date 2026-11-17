from models.learning_irt import IRTItem
from datetime import datetime, timezone
from typing import Annotated
from beanie import Document, Indexed, PydanticObjectId
from pydantic import BaseModel, Field
from models.training.competency_framework import CompetencyRef
from pymongo import IndexModel
from models.theory_test.question import Difficulty, QuestionContent

class TestItem(BaseModel):
    difficulty: Difficulty = Difficulty.MEDIUM
    irt: IRTItem | None = None
    question_id: PydanticObjectId
    question_version: int
    topic_codes: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    question_snapshot: QuestionContent
    max_score: float = Field(gt=0, le=100, allow_inf_nan=False)

class TheoryTest(Document):
    code: Annotated[str, Indexed(unique=True)]
    title: str
    topic_code: str
    topic_name: str
    questions: list[TestItem]
    time_limit_seconds: int | None = None
    is_active: bool = True
    version: int = 1
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "theory_tests"
