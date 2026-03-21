from pydantic import BaseModel
from database.schemas import BaseDocument
from typing import List, Optional
from datetime import datetime
from bson import ObjectId
from beanie import Document


class ChatbotSession(Document):
    user_id: str
    title: str
    created_at: str

    class Config:
        populate_by_name = True
        arbitrary_types_allowed = True
        json_encoders = {
            ObjectId: str,
            datetime: lambda v: v.isoformat(),
        }
    
    class Settings:
        name = "ChatbotSessions"