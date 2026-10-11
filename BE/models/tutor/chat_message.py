import enum
from datetime import datetime, timezone
from typing import Annotated, Any

from beanie import Document, Indexed, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, AliasChoices, field_validator, model_validator
from pymongo import IndexModel

from core.objectid import validate_object_id
from services.llm.types import TokenUsage


class MessageRole(str, enum.Enum):
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"  # Legacy documents only; new system prompts are not persisted.


class MessageType(str, enum.Enum):
    TEXT = "text"
    VOICE = "voice"
    IMAGE = "image"
    ACTION = "action"


class MessageStatus(str, enum.Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"

    def can_transition_to(self, target: "MessageStatus") -> bool:
        """Pure contract; persistence must enforce it with a conditional update."""
        transitions = {
            self.PENDING: {self.PROCESSING, self.FAILED, self.CANCELLED},
            self.PROCESSING: {self.COMPLETED, self.FAILED, self.CANCELLED},
            self.COMPLETED: set(),
            self.FAILED: set(),
            self.CANCELLED: set(),
        }
        return target == self or target in transitions[self]


class ToolExecutionStatus(str, enum.Enum):
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    SKIPPED = "skipped"
    CANCELLED = "cancelled"


class Citation(BaseModel):
    source_type: str
    source_id: str | None = None
    label: str
    excerpt: str
    metadata: dict[str, Any] = Field(default_factory=dict)


class ToolExecution(BaseModel):
    """Safe persisted trace; native messages and raw arguments/results stay turn-local."""

    model_config = ConfigDict(extra="forbid", from_attributes=True)

    name: str = Field(min_length=1)
    call_id: str = ""  # Empty only for legacy traces.
    status: ToolExecutionStatus
    argument_summary: str | None = None
    result_summary: str | None = None
    duration_ms: int | None = Field(
        default=None, ge=0, validation_alias=AliasChoices("duration_ms", "duration_time")
    )
    error_code: str | None = None


class TutorChatbotMessage(Document):
    conversation_id: Annotated[PydanticObjectId, Indexed()]
    user_id: Annotated[PydanticObjectId, Indexed()]
    generation: int = Field(default=0, ge=0)
    sequence: int = Field(ge=1)
    role: MessageRole
    message_type: MessageType = MessageType.TEXT
    status: MessageStatus = MessageStatus.COMPLETED
    content: str = ""
    parent_message_id: str | None = None  # Assistant always references its user message.
    replaces_message_id: str | None = None  # Regenerated assistant references the old answer.
    is_superseded: bool = False  # Set on old answer only after replacement completes.
    client_message_id: str | None = Field(default=None, min_length=1, max_length=128)
    execution_id: str | None = None

    citations: list[Citation] = Field(default_factory=list)
    tool_executions: list[ToolExecution] = Field(default_factory=list)

    provider: str | None = None
    model: str | None = None
    finish_reason: str | None = None
    usage: TokenUsage | None = None
    error_code: str | None = None
    error_message: str | None = None  # Safe public message, not exception text.

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    completed_at: datetime | None = None
    updated_at: datetime | None = None

    @field_validator("parent_message_id", "replaces_message_id")
    @classmethod
    def validate_references(cls, value: str | None) -> str | None:
        return validate_object_id(value) if value is not None else None

    @field_validator("client_message_id")
    @classmethod
    def normalize_client_id(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Client message ID must not be blank")
        return value

    @model_validator(mode="after")
    def validate_message_contract(self):
        if self.role == MessageRole.USER:
            if self.status != MessageStatus.COMPLETED or not self.content.strip():
                raise ValueError("User messages must be completed and non-blank")
            if self.parent_message_id or self.replaces_message_id or self.is_superseded or self.tool_executions:
                raise ValueError("User messages cannot contain assistant replacement or tool trace data")
        if self.role == MessageRole.ASSISTANT:
            if self.parent_message_id is None:
                raise ValueError("Assistant message must reference its user message")
            if self.status == MessageStatus.COMPLETED and not self.content.strip():
                raise ValueError("Completed assistant response must not be blank")
        if self.replaces_message_id and self.role != MessageRole.ASSISTANT:
            raise ValueError("Only assistant messages can replace an answer")
        if self.is_superseded and (
            self.role != MessageRole.ASSISTANT or self.status != MessageStatus.COMPLETED
        ):
            raise ValueError("Only a completed assistant response can be superseded")
        return self

    class Settings:
        name = "tutor_chatbot_messages"
        indexes = [
            IndexModel(
                [("conversation_id", 1), ("sequence", 1)],
                unique=True, name="chat_conversation_sequence_unique",
            ),
            IndexModel(
                [("conversation_id", 1), ("client_message_id", 1)],
                unique=True, name="chat_client_message_unique",
                partialFilterExpression={"client_message_id": {"$type": "string"}},
            ),
        ]
