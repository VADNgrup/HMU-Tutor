from typing import List, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel


class RubricLevelInfo(BaseModel):
    min_score: float
    max_score: float
    description: str


class RubricCriterion(BaseModel):
    ref_id: PydanticObjectId
    title: str
    description: Optional[str] = None
    levels: List[RubricLevelInfo]


class InterviewGradingPayload(BaseModel):
    attempt_id: PydanticObjectId
    patient_info: dict
    instruction: Optional[str] = None
    rubrics: List[RubricCriterion]
    transcript: str
