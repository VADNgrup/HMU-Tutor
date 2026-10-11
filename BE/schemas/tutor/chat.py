from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict, Field, field_validator
from core.objectid import validate_object_id
from models.tutor.chat_conversation import ConversationStatus
from models.tutor.chat_message import (
    Citation,
    MessageRole,
    MessageStatus,
    MessageType,
    ToolExecution,
)
from services.llm.types import TokenUsage

class ChatConversationCreateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)

class ChatConversationUpdateRequest(BaseModel):
    status: ConversationStatus

class ChatTurnRequest(BaseModel):
    content: str = Field(min_length=1, max_length=20000)
    message_type: MessageType = MessageType.TEXT
    client_message_id: str | None = Field(default=None, min_length=1, max_length=128)
    parent_message_id: str | None = None
    generation: int = Field(default=0, ge=0)

    @field_validator("content")
    @classmethod
    def validate_non_blank_content(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message content must not be blank")
        return value

    @field_validator("parent_message_id")
    @classmethod
    def validate_parent_message_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return validate_object_id(value)

class ChatConversationSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    status: ConversationStatus
    conversation_summary: str | None = None
    summary_through_seq: int = Field(ge=0)
    message_count: int = Field(ge=0)
    generation: int = Field(ge=0)
    last_message_preview: str | None = None
    last_message_at: datetime | None = None
    created_at: datetime
    updated_at: datetime | None = None

    @field_validator("id", "user_id", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value: Any) -> str:
        return str(value) if value is not None else value

class ChatConversationListResponse(BaseModel):
    items: list[ChatConversationSummaryResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)

class ChatCitationResponse(Citation):
    pass

class ChatToolExecutionResponse(ToolExecution):
    pass

class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str
    user_id: str
    generation: int = Field(ge=0)
    sequence: int = Field(ge=0)
    role: MessageRole
    message_type: MessageType
    status: MessageStatus
    content: str
    parent_message_id: str | None = None
    client_message_id: str | None = None
    citations: list[ChatCitationResponse] = Field(default_factory=list)
    tool_executions: list[ChatToolExecutionResponse] = Field(default_factory=list)
    provider: str | None = None
    model: str | None = None
    finish_reason: str | None = None
    usage: TokenUsage | None = None
    error_code: str | None = None
    error_message: str | None = None
    created_at: datetime
    completed_at: datetime | None = None

    @field_validator("id", "conversation_id", "user_id", mode="before")
    @classmethod
    def convert_object_ids_to_str(cls, value: Any) -> str:
        return str(value) if value is not None else value

class ChatMessageListResponse(BaseModel):
    items: list[ChatMessageResponse]
    total: int = Field(ge=0)
    offset: int = Field(ge=0)
    limit: int = Field(ge=1)
    next_sequence: int | None = Field(default=None, ge=0)

class ChatTurnAcceptedResponse(BaseModel):
    conversation_id: str
    execution_id: str
    user_message_id: str
    assistant_message_id: str
    status: MessageStatus = MessageStatus.PENDING
