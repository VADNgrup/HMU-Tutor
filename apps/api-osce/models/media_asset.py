from datetime import datetime
from typing import Optional

import pymongo
from beanie import Document
from pydantic import Field

from models.enums import AssetScope, MediaType


class MediaAsset(Document):
    media_type: MediaType
    scope: AssetScope = AssetScope.STATION_OWNED
    object_key: str
    original_filename: str
    mime_type: str
    size_bytes: int
    content_encoding: Optional[str] = None

    title: Optional[str] = None
    specialty: Optional[str] = None
    folder_label: Optional[str] = None
    author: Optional[str] = None
    license: Optional[str] = None
    attribution: Optional[str] = None
    source_url: Optional[str] = None
    preview_object_key: Optional[str] = None
    owner_station_code: Optional[str] = None

    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_media_assets"
        indexes = [
            pymongo.IndexModel([("object_key", 1)], unique=True),
            pymongo.IndexModel([("scope", 1), ("specialty", 1)]),
        ]
