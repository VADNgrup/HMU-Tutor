from pydantic import BaseModel, Field
from typing import Any
from datetime import datetime

class WebSettingCreateOrUpdate(BaseModel):
    name: str = Field(..., max_length=100)
    config: dict[str, Any] = Field(default_factory=dict)
    schema: dict[str, Any] = Field(default_factory=dict)

class WebSettingResponse(BaseModel):
    name: str
    config: dict[str, Any]
    schema: dict[str, Any] = Field(default_factory=dict)
    updated_at: datetime | None = None
    updated_by: str | None = None
