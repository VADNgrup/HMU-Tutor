from datetime import datetime, timezone
from typing import Any
from beanie import Document
from pydantic import Field
from pymongo import IndexModel

class WebSetting(Document):
    name: str = Field(..., unique=True)
    config: dict[str, Any] = Field(default_factory=dict)
    schema: dict[str, Any] = Field(default_factory=dict)
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_by: str | None = None

    class Settings:
        name = "web_setting"
        indexes = [
            IndexModel([("name", 1)], unique=True),
        ]
