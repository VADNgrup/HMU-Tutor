from pydantic import BaseModel
from database.schemas import BaseDocument
from typing import List, Optional
from datetime import datetime
from bson import ObjectId
from beanie import Document


class Post(Document):
    author_id: str
    title: str
    content: str
    tags: Optional[List[str]] = None
    votes_count: int
    comments_count: int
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
        name = "Posts"