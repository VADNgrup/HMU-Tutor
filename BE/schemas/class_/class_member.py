from pydantic import BaseModel, field_validator
from typing import Optional
from datetime import datetime
from uuid import UUID
from models.class_.class_member import ClassRole

class ClassMemberCreate(BaseModel):
    user_id: str
    class_role: ClassRole = ClassRole.RESIDENT

    field_validator('user_id')
    @classmethod
    def validate_user_id(cls, v: str) -> str:
        # Validate UUID format
        try:
            UUID(v)
        except ValueError:
            raise ValueError('Invalid user_id format. Must be a valid UUID')
        return v

class ClassMemberBulkCreate(BaseModel):
    user_ids: list[str]
    class_role: ClassRole = ClassRole.RESIDENT
    
    @field_validator('user_ids')
    @classmethod
    def validate_user_ids(cls, v: list[str]) -> list[str]:
        if not v:
            raise ValueError('user_ids cannot be empty')
        if len(v) > 100:  
            raise ValueError('Cannot add more than 100 members at once')

        for uid in v:
            try:
                UUID(uid)
            except ValueError:
                raise ValueError(f'Invalid user_id format: {uid}. Must be a valid UUID')
        
        if len(v) != len(set(v)):
            raise ValueError('Duplicate user_ids found')
        return v

class ClassMemberAssign(BaseModel):
    class_role: ClassRole

class ClassMemberResponse(BaseModel):
    user_id: str
    class_id: str
    class_role: ClassRole
    joined_at: datetime
    
    user_email: Optional[str] = None
    user_full_name: Optional[str] = None
    
    class Config:
        from_attributes = True
    
    @field_validator('user_id', 'class_id', mode='before')
    @classmethod
    def convert_uuid_to_str(cls, v):
        if isinstance(v, UUID):
            return str(v)
        return v

class ClassMemberListResponse(BaseModel):
    members: list[ClassMemberResponse]
    total: int
    offset: int
    limit: int
