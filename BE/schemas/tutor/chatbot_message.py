from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

class ChatbotMessageCreate(BaseModel):
    student_id: str
    role: str 
    content: str
    attachments: Optional[List[str]] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)

    # class Config:
    #     json_schema_extra = {
    #         "example": {
    #             "title": "post title",
    #             "content": "post content",
    #             "tags": ["OSCE", "Medical"],
    #         }
    #     }

class ChatbotMessageUpdate(BaseModel):
    id: Optional[str] = None
    session_id: Optional[str] = None
    role: Optional[str] = None
    content: Optional[str] = None
    attachments: Optional[List[str]] = None
    created_at: Optional[datetime]