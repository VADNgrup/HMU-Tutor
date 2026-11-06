from datetime import datetime

import pymongo
from beanie import Document
from pydantic import Field

from models.enums import MediaType


class MediaAsset(Document):
    media_type: MediaType
    object_key: str
    original_filename: str
    mime_type: str
    size_bytes: int
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_media_assets"
        indexes = [
            pymongo.IndexModel([("object_key", 1)], unique=True),
        ]
