from pydantic import BaseModel
from database.schemas import BaseDocument
from typing import List, Optional
from datetime import datetime
from bson import ObjectId
from beanie import Document

class Comment(Document):
    post_id: str
    author_id: str
    content: str
    votes_count: int
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        populate_by_name = True
        arbitrary_types_allowed = True
        json_encoders = {
            ObjectId: str,
            datetime: lambda v: v.isoformat(),
        }

    class Settings:
        name = "Comments"