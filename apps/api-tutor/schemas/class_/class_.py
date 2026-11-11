from pydantic import BaseModel, field_validator
from typing import Optional
from datetime import datetime

class ClassCreate(BaseModel):
    name: str
    academic_year: str
    specialty_code: str | None = None

class ClassUpdate(BaseModel):
    name: Optional[str] = None
    academic_year: Optional[str] = None
    specialty_code: str | None = None
    is_active: Optional[bool] = None

class ClassResponse(BaseModel):
    id: str
    name: str
    academic_year: str
    specialty_code: str | None = None
    is_active: bool
    members_count: int = 0
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
            from_attributes = True
    
    @field_validator('id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v

class ClassListResponse(BaseModel):
    classes: list[ClassResponse]
    total: int
    offset: int
    limit: int
