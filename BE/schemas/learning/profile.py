from pydantic import BaseModel, field_validator
from typing import Optional
from uuid import UUID
from datetime import datetime

class UserInfo(BaseModel):
    id: str
    full_name: str
    role: str

    @field_validator('id', mode='before')
    @classmethod
    def convert_uuid_to_str(cls, v):
        if isinstance(v, UUID):
            return str(v)
        return v

class LearningProfileResponse(BaseModel):
    id: str
    user_id: str
    user_info: UserInfo
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True
    
    @field_validator('id', 'user_id', mode='before')
    @classmethod
    def convert_uuid_to_str(cls, v):
        if isinstance(v, UUID):
            return str(v)
        return v