import enum
from datetime import datetime, timezone
from typing import Optional, Annotated
from beanie import Document, Indexed, PydanticObjectId
from pydantic import Field, field_validator, model_validator

class ConversationStatus(str, enum.Enum):
    ACTIVE = "active"
    ARCHIVED = "archived"
    DELETED = "deleted"

class TutorChatbotConversation(Document):
    user_id: Annotated[PydanticObjectId, Indexed()]
    title: str = Field(default="Hội thoại mới", min_length=1, max_length=160)
    status: ConversationStatus = ConversationStatus.ACTIVE
    conversation_summary: Optional[str] = None  # Tóm tắt nội dung hội thoại
    summary_through_seq: int = Field(default=0, ge=0)
    summary_generation: Optional[int] = Field(default=None, ge=0)
    summary_updated_at: Optional[datetime] = None
    next_seq: int = Field(default=1, ge=1)       # Next global sequence, including variants.
    message_count: int = Field(default=0, ge=0) # All persisted messages, including variants.
    generation: int = Field(default=0, ge=0)    # Server-owned history revision on regenerate.
    last_message_preview: Optional[str] = None  # Preview tin nhắn cuối
    last_message_at: Optional[datetime] = None
    system_prompt_version: Optional[str] = None  # Version system prompt đã dùng
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = None

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Conversation title must not be blank")
        return value

    @model_validator(mode="after")
    def validate_summary(self):
        if self.conversation_summary is None:
            if self.summary_through_seq or self.summary_generation is not None or self.summary_updated_at is not None:
                raise ValueError("An absent summary must have no checkpoint or timestamp")
        else:
            if not self.conversation_summary.strip():
                raise ValueError("Conversation summary must not be blank")
            if self.summary_generation != self.generation:
                raise ValueError("Summary generation must match the history revision")
            if not 0 < self.summary_through_seq < self.next_seq:
                raise ValueError("Summary checkpoint must reference an allocated sequence")
            if self.summary_updated_at is None:
                raise ValueError("Summary timestamp is required")
        return self

    class Settings:
        name = "tutor_chatbot_conversations"
        indexes = ["status", "last_message_at"]
