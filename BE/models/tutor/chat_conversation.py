import enum
from datetime import datetime, timezone
from typing import Optional, Annotated
from beanie import Document, Indexed, PydanticObjectId
from pydantic import Field

class ConversationStatus(str, enum.Enum):
    ACTIVE = "active"
    ARCHIVED = "archived"
    DELETED = "deleted"

class TutorChatbotConversation(Document):
    user_id: Annotated[PydanticObjectId, Indexed()]
    status: ConversationStatus = ConversationStatus.ACTIVE
    conversation_summary: Optional[str] = None  # Tóm tắt nội dung hội thoại
    summary_through_seq: int = 0                # Sequence number đã được tóm tắt đến
    summary_updated_at: Optional[datetime] = None
    next_seq: int = 0                           # Sequence number tiếp theo cho message
    message_count: int = 0                      # Tổng số tin nhắn
    generation: int = 0                         # Số lần regenerate
    last_message_preview: Optional[str] = None  # Preview tin nhắn cuối
    last_message_at: Optional[datetime] = None
    system_prompt_version: Optional[str] = None  # Version system prompt đã dùng
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = None

    class Settings:
        name = "tutor_chatbot_conversations"
        indexes = ["status", "last_message_at"]
