from pydantic import BaseModel
from typing import List, Optional


class NotebookNoteCreate(BaseModel):
    title: str
    content: str = ''
    tags: Optional[List[str]] = None
    is_public: bool = False


class NotebookNoteUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    tags: Optional[List[str]] = None
    is_public: Optional[bool] = None


class NotebookNoteShare(BaseModel):
    user_ids: List[str] = []
    is_public: Optional[bool] = None


class NotebookFileUpload(BaseModel):
    file_name: str
    mime_type: str = 'application/octet-stream'
    content_base64: str
