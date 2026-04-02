from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
from bson import ObjectId
from beanie import Document


class NotebookNote(Document):
    owner_id: str
    title: str
    content: str
    tags: Optional[List[str]] = None
    is_public: bool = False
    shared_with: Optional[List[str]] = None
    file_ids: Optional[List[str]] = None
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
        name = 'NotebookNotes'
