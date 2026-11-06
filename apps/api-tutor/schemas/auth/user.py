from pydantic import BaseModel, field_validator
from models import UserRole
from typing import Optional
from datetime import datetime

class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    role: UserRole
    avatar_url: Optional[str] = None
    specialty_code: Optional[str] = None
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

    @field_validator('id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v

class UserUpdate(BaseModel):
    specialty_code: str | None = None
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None
