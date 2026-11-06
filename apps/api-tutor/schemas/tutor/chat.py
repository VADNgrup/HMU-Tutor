from datetime import datetime, timezone
from typing import Any
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from core.objectid import validate_object_id
from models import ConversationStatus, MessageRole, MessageStatus, MessageType
from services.llm.types import TokenUsage

class _ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

class ChatConversationCreateRequest(_ChatRequest):
    title: str | None = Field(default=None, min_length=1, max_length=160)

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Conversation title must not be blank")
        return value

class ChatConversationUpdateRequest(ChatConversationCreateRequest):
    status: ConversationStatus | None = None

    @model_validator(mode="after")
    def validate_update(self):
        if self.title is None and self.status is None:
            raise ValueError("Provide a title or status to update")
        if self.status == ConversationStatus.DELETED:
            raise ValueError("Use the delete operation to delete a conversation")
        return self

class _ChatIdempotentRequest(_ChatRequest):
    client_message_id: str = Field(min_length=1, max_length=128)

    @field_validator("client_message_id")
    @classmethod
    def normalize_client_id(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Client message ID must not be blank")
        return value

class ChatTurnRequest(_ChatIdempotentRequest):
    content: str = Field(min_length=1, max_length=20000)
    message_type: MessageType = MessageType.TEXT

    @field_validator("content")
    @classmethod
    def validate_non_blank_content(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message content must not be blank")
        return value

class ChatRegenerateRequest(_ChatIdempotentRequest):
    assistant_message_id: str

    @field_validator("assistant_message_id")
    @classmethod
    def validate_target(cls, value: str) -> str:
        return validate_object_id(value)


class ChatConversationSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    title: str
    status: ConversationStatus
    conversation_summary: str | None = None
    summary_through_seq: int = Field(ge=0)
    summary_generation: int | None = Field(default=None, ge=0)
    summary_updated_at: datetime | None = None
    message_count: int = Field(ge=0)
    generation: int = Field(ge=0)
    last_message_preview: str | None = None
    last_message_at: datetime | None = None
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("created_at", "updated_at", "last_message_at", "summary_updated_at", mode="after")
    @classmethod
    def ensure_utc_tz(cls, value: datetime | None) -> datetime | None:
        if value is not None and value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value

    @field_validator("id", "user_id", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value: Any) -> str:
        return str(value) if value is not None else value

class ChatConversationListResponse(BaseModel):
    items: list[ChatConversationSummaryResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)

class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str
    user_id: str
    generation: int = Field(ge=0)
    sequence: int = Field(ge=1)
    role: MessageRole
    message_type: MessageType
    status: MessageStatus
    content: str
    parent_message_id: str | None = None
    replaces_message_id: str | None = None
    is_superseded: bool = False
    execution_id: str | None = None
    client_message_id: str | None = None
    provider: str | None = None
    model: str | None = None
    finish_reason: str | None = None
    usage: TokenUsage | None = None
    error_code: str | None = None
    error_message: str | None = None
    created_at: datetime
    completed_at: datetime | None = None

    @field_validator("created_at", "completed_at", mode="after")
    @classmethod
    def ensure_utc_tz(cls, value: datetime | None) -> datetime | None:
        if value is not None and value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value

    @field_validator("id", "conversation_id", "user_id", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value: Any) -> str:
        return str(value) if value is not None else value

class ChatMessageListResponse(BaseModel):
    items: list[ChatMessageResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
    next_sequence: int | None = Field(default=None, ge=1)

class ChatTurnAcceptedResponse(BaseModel):
    conversation_id: str
    execution_id: str
    user_message_id: str
    assistant_message_id: str
    generation: int = Field(default=0, ge=0)
    status: MessageStatus = MessageStatus.PENDING
