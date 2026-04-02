from datetime import datetime
from bson import ObjectId
from beanie import Document


class NotebookFileChunk(Document):
    file_id: str
    owner_id: str
    chunk_index: int
    payload: bytes
    created_at: datetime

    class Config:
        populate_by_name = True
        arbitrary_types_allowed = True
        json_encoders = {
            ObjectId: str,
            datetime: lambda v: v.isoformat(),
        }

    class Settings:
        name = 'NotebookFileChunks'
