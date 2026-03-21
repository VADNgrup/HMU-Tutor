from pydantic import BaseModel, EmailStr
from typing import Optional, List

class PostCreate(BaseModel):
    title: str
    content: str
    tags: Optional[List[str]] = None

    class Config:
        json_schema_extra = {
            "example": {
                "title": "post title",
                "content": "post content",
                "tags": ["OSCE", "Medical"],
            }
        }

class PostUpdate(BaseModel):
    id: Optional[str] = None
    title: Optional[str] = None
    content: Optional[str] = None
    tags: Optional[List[str]] = None