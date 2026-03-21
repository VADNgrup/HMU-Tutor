from pydantic import BaseModel
from database.schemas import BaseDocument
from typing import List, Optional
from datetime import datetime
from bson import ObjectId
from beanie import Document
from enum import Enum

class Role(str, Enum):
    STUDENT = "student"
    TUTOR = "tutor"

class ChatbotMessage(Document):
    session_id: str
    role: Role
    content: str
    attachments: Optional[List[str]] = None
    created_at: str

    class Config:
        populate_by_name = True
        arbitrary_types_allowed = True
        json_encoders = {
            ObjectId: str,
            datetime: lambda v: v.isoformat(),
        }
    
    class Settings:
        name = "ChatbotMessages"