from pydantic import BaseModel, ConfigDict, Field, field_validator
from models.theory_test.question import Difficulty
from datetime import datetime
from beanie import PydanticObjectId
from models.theory_test.session import SessionStatus
from schemas.theory_test.theory_test import SessionItemResponse

class AdaptiveStartRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    topic_codes: list[str] = Field(min_length=1)
    max_questions: int = Field(ge=1, le=100)
    initial_difficulty: Difficulty = Difficulty.MEDIUM
    replace_active: bool = False

    @field_validator("topic_codes")
    @classmethod
    def validate_topics(cls, codes):
        codes = [code.strip() for code in codes]
        if any(not code for code in codes) or len(codes) != len(set(codes)):
            raise ValueError("Topic codes must be nonempty and unique")
        return codes

class AdaptiveAnswerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_version: int = Field(ge=1)
    item_id: str = Field(min_length=1)
    mcq_selected: str = Field(min_length=1, max_length=20)

class AdaptiveSessionResponse(BaseModel):
    id: PydanticObjectId
    status: SessionStatus
    items: list[SessionItemResponse]
    mcq_score: float | None
    mcq_max_score: float
    started_at: datetime
    submitted_at: datetime | None
    graded_at: datetime | None
    version: int
    topic_codes: list[str]
    max_questions: int
    initial_difficulty: Difficulty
    answered_count: int
