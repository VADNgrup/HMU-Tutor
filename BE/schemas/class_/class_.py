from pydantic import BaseModel, field_validator
from typing import Optional
from uuid import UUID
from datetime import datetime

class ClassCreate(BaseModel):
    name: str
    academic_year: str

class ClassUpdate(BaseModel):
    name: Optional[str] = None
    academic_year: Optional[str] = None
    is_active: Optional[bool] = None

class ClassResponse(BaseModel):
    id: str
    name: str
    academic_year: str
    is_active: bool
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
            from_attributes = True
    
    @field_validator('id', mode='before')
    @classmethod
    def convert_uuid_to_str(cls, v):
        if isinstance(v, UUID):
            return str(v)
        return v

class ClassListResponse(BaseModel):
    classes: list[ClassResponse]
    total: int
    offset: int
    limit: int