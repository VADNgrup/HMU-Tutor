from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class ChatbotSessionCreate(BaseModel):
    user_id: str
    title: str
    created_at: datetime

    # class Config:
    #     json_schema_extra = {
    #         "example": {
    #             "title": "post title",
    #             "content": "post content",
    #             "tags": ["OSCE", "Medical"],
    #         }
    #     }

class ChatbotSessionUpdate(BaseModel):
    id: Optional[str]
    user_id: Optional[str]
    title: Optional[str]
    created_at: Optional[str]