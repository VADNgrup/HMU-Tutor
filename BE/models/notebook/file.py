from typing import Optional
from datetime import datetime
from bson import ObjectId
from beanie import Document


class NotebookFile(Document):
    note_id: str
    owner_id: str
    file_name: str
    mime_type: str
    original_size: int
    compressed_size: int
    chunk_count: int
    created_at: datetime

    class Config:
        populate_by_name = True
        arbitrary_types_allowed = True
        json_encoders = {
            ObjectId: str,
            datetime: lambda v: v.isoformat(),
        }

    class Settings:
        name = 'NotebookFiles'
