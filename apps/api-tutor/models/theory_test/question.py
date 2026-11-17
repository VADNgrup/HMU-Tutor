from models.learning_irt import ContentStatus
from models.learning_irt import IRTItem
from datetime import datetime, timezone
from enum import Enum
from typing import Annotated
from beanie import Document, Indexed
from pydantic import BaseModel, Field
from models.training.competency_framework import CompetencyRef

class Difficulty(str, Enum):
    EASY = "EASY"
    MEDIUM = "MEDIUM"
    HARD = "HARD"

class QuestionType(str, Enum):
    MCQ = "MCQ"     # Multi Choice Question
    SA = "SA"       # Short answer

class MCQOption(BaseModel):
    key: str = Field(min_length=1, max_length=20)
    text: str = Field(min_length=1, max_length=2000)

class MCQContent(BaseModel):
    options: list[MCQOption] = Field(min_length=2, max_length=10)
    correct_key: str

class SAAnswerPoint(BaseModel):
    description: str
    accepted_answer: list[str]
    weight: float = Field(default=1, gt=0)


class SAContent(BaseModel):
    reference_answer: str | None = Field(default=None, max_length=10000)
    answer_points: list[SAAnswerPoint] = Field(default_factory=list)

class QuestionContent(BaseModel):
    type: QuestionType
    stem: str = Field(min_length=1, max_length=10000)
    image_url: str | None = None
    mcq_content: MCQContent | None = None
    sa_content: SAContent | None = None
    explanation: str | None = Field(default=None, max_length=10000)

class TheoryQuestion(Document):
    status: ContentStatus = "DRAFT"
    difficulty: Difficulty = Difficulty.MEDIUM
    irt: IRTItem | None = None
    code: Annotated[str, Indexed(unique=True)]
    topic_codes: list[str] = Field(default_factory=list)
    competency_refs: list[CompetencyRef] = Field(default_factory=list)
    content: QuestionContent
    is_active: bool = True
    version: int = 1
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "theory_questions"
