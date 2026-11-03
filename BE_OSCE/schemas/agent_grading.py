from typing import List, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel


class TheoryItemGrade(BaseModel):
    ref_id: PydanticObjectId
    is_correct: bool
    score: float
    feedback: Optional[str] = None


class TheoryAttemptGrade(BaseModel):
    attempt_id: PydanticObjectId
    items: List[TheoryItemGrade]


class TheoryGradingResult(BaseModel):
    attempts: List[TheoryAttemptGrade]


class InterviewItemGrade(BaseModel):
    ref_id: PydanticObjectId
    awarded_score: float
    feedback: Optional[str] = None


class InterviewAttemptGrade(BaseModel):
    attempt_id: PydanticObjectId
    items: List[InterviewItemGrade]
    overall_feedback: Optional[str] = None


class InterviewGradingResult(BaseModel):
    attempts: List[InterviewAttemptGrade]
