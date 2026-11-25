from datetime import datetime, timezone
from enum import Enum
from typing import Optional, Union
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field


class DocumentCategory(str, Enum):
    PHAC_DO = "PHAC_DO"
    GIAO_TRINH = "GIAO_TRINH"
    CA_BENH = "CA_BENH"
    BANG_KIEM_OSCE = "BANG_KIEM_OSCE"
    BAI_BAO = "BAI_BAO"


class DocumentIngestionStatus(BaseModel):
    uploaded_minio: bool = False
    indexed_chatbot: bool = False
    synced_kg: bool = False
    error_message: Optional[str] = None


class KnowledgeDocument(Document):
    id: Optional[Union[PydanticObjectId, str]] = None
    space_id: str = "chung"
    space_name: str = "Kho học liệu dùng chung"
    title: str = "Tài liệu y khoa"
    category: DocumentCategory = DocumentCategory.GIAO_TRINH
    publisher: Optional[str] = None
    year: Optional[int] = None
    topic_codes: list[str] = Field(default_factory=list)
    raw_file_name: str = "tailieu.pdf"
    raw_file_path: str = ""
    raw_file_size: int = 0
    raw_content_type: str = "application/pdf"
    markdown_file_path: Optional[str] = None
    markdown_char_count: int = 0
    chunks_file_path: Optional[str] = None
    total_chunks: int = 0
    status: DocumentIngestionStatus = Field(default_factory=DocumentIngestionStatus)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "knowledge_documents"
