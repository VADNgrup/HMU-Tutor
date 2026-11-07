from pydantic import BaseModel, field_validator
from typing import Optional, List, Any
from datetime import datetime
from models import StepStatus
from beanie import PydanticObjectId
from models.tutor.learning_profile import FrameworkProgress
from pydantic import Field

class UserInfo(BaseModel):
    id: str
    full_name: str
    role: str

    @field_validator('id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v

class LearningProfileResponse(BaseModel):
    id: str
    user_id: str
    specialty_code: str | None = None
    user_info: UserInfo
    framework_progress: list[FrameworkProgress] = Field(default_factory=list)
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True
    
    @field_validator('id', 'user_id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v


class LearningPathStepResponse(BaseModel):
    id: str
    step_order: int
    status: StepStatus
    reason: Optional[str] = None
    content: Optional[dict[str, Any]] = None
    created_at: datetime

    class Config:
        from_attributes = True
    
    @field_validator('id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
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
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v

