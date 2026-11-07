from typing import Literal
from pydantic import BaseModel, Field
from models.theory_test.question import SAAnswerPoint

class SAGradingRequest(BaseModel):
    answer_points: list[SAAnswerPoint] = Field(min_length=1)
    student_answer: str

class SAAnswerPointResult(BaseModel):
    similarity: float

class SAGradingResponse(BaseModel):
    level: int = Field(ge=1, le=4)
    similarity: float
    status: Literal["empty", "model_graded"]
    answer_points: list[SAAnswerPointResult]
