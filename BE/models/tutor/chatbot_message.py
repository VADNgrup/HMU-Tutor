from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime
from bson import ObjectId
from beanie import Document
from enum import Enum

class Role(str, Enum):
    STUDENT = "student"
    TUTOR = "tutor"

class ChatbotMessage(Document):
    student_id: str
    role: Role
    content: str
    attachments: Optional[List[str]] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True
        arbitrary_types_allowed = True
        json_encoders = {
            ObjectId: str,
            datetime: lambda v: v.isoformat(),
        }
    
    class Settings:
        name = "Tutor_ChatbotMessages"
        index = [
            [("student_id", 1), ("created_at", -1)]
        ]