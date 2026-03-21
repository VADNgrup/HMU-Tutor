from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class CommentCreate(BaseModel):
    content: str

    class Config:
        json_schema_extra = {
            "example": {
                "content": "Nội dung bình luận"
            }
        }


class CommentUpdate(BaseModel):
    content: Optional[str] = None
