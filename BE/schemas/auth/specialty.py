from pydantic import BaseModel, field_validator
from uuid import UUID
from typing import Optional

class SpecialtyResponse(BaseModel):
    id: str
    name: str
    code: str
    major_specialty: str
    
    class Config:
        from_attributes = True
    
    @field_validator('id', mode='before')
    @classmethod
    def convert_uuid_to_str(cls, v):
        if isinstance(v, UUID):
            return str(v)
        return v

class UserSpecialtyAssign(BaseModel):
    user_id: str
    specialty_id: str
    
    @field_validator('user_id', 'specialty_id')
    @classmethod
    def validate_uuids(cls, v: str) -> str:
        try:
            UUID(v)
        except ValueError:
            raise ValueError('Invalid UUID format')
        return v