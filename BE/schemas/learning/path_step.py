from pydantic import BaseModel, field_validator
from typing import Optional, List
from uuid import UUID
from datetime import datetime
from schemas.learning.profile import LearningProfileResponse
from models.learning.path_step import StepStatus

class LearningPathStepResponse(BaseModel):
    id: str
    step_order: int
    status: StepStatus
    reason: Optional[str] = None
    content: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
    
    @field_validator('id', mode='before')
    @classmethod
    def convert_uuid_to_str(cls, v):
        if isinstance(v, UUID):
            return str(v)
        return v

class ProfileWithPathResponse(BaseModel):
    profile: LearningProfileResponse
    current_path: List[LearningPathStepResponse]

class ClassLearningPathAggregateResponse(BaseModel):
    class_id: str
    total_residents: int
    profiles_with_paths: List[ProfileWithPathResponse]

    @field_validator('class_id', mode='before')
    @classmethod
    def convert_uuid_to_str(cls, v):
        if isinstance(v, UUID):
            return str(v)
        return v