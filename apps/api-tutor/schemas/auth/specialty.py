from pydantic import BaseModel, field_validator
from core.objectid import validate_object_id

class SpecialtyResponse(BaseModel):
    id: str
    name: str
    code: str
    major_specialty: str
    
    class Config:
        from_attributes = True
    
    @field_validator('id', mode='before')
    @classmethod
    def convert_id_to_str(cls, v):
        if v is not None:
            return str(v)
        return v

class UserSpecialtyAssign(BaseModel):
    user_id: str
    specialty_id: str
    
    @field_validator('user_id', 'specialty_id')
    @classmethod
    def validate_uuids(cls, v: str) -> str:
        return validate_object_id(v)
