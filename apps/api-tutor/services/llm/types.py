from pydantic import BaseModel, Field
from typing import Any, Generic, TypeVar
from enum import Enum

class MessageRole(str, Enum):
    SYSTEM = "system"
    USER = "user"
    ASSISTANT = "assistant"
    TOOL = "tool"

class ToolCall(BaseModel):
    id: str
    name: str
    arguments: dict[str, Any]

class LLMMessage(BaseModel):
    role: MessageRole
    content: str | None = None
    tool_calls: list[ToolCall] = Field(default_factory=list)
    tool_call_id: str | None = None
    name: str | None = None

class ToolDefinition(BaseModel):
    name: str
    description: str
    parameters: dict[str, Any]

class ResponseFormatType(str, Enum):
    TEXT = "text"
    JSON_OBJECT = "json_object"
    JSON_SCHEMA = "json_schema"

class ResponseFormat(BaseModel):
    type: ResponseFormatType = ResponseFormatType.TEXT
    name: str | None = None
    schema_: dict[str, Any] | None = Field(default = None, alias="schema")

class LLMRequest(BaseModel):
    messages: list[LLMMessage]
    tools: list[ToolDefinition] = Field(default_factory=list)
    tool_choice: str | dict[str, Any] | None = None
    temperature: float | None = None
    max_tokens: int | None = Field(default=None, ge=1)
    max_input_tokens: int | None = Field(default=None, ge=1)
    timeout_seconds: float | None = Field(default=None, gt=0)
    stop: list[str] = Field(default_factory=list)
    response_format: ResponseFormat | None = None
    request_id: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)

class TokenUsage(BaseModel):
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0

class LLMResponse(BaseModel):
    content: str = ""
    tool_calls: list[ToolCall] = Field(default_factory=list)

    finish_reason: str | None = None
    usage: TokenUsage = Field(default_factory=TokenUsage)

    model: str
    latency_ms: int = 0

    @property
    def has_tool_calls(self) -> bool:
        return bool(self.tool_calls)

class LLMStreamEventType(str, Enum):
    TEXT_DELTA = "text_delta"
    TOOL_CALL_DELTA = "tool_call_delta"
    COMPLETED = "completed"

class LLMStreamEvent(BaseModel):
    type: LLMStreamEventType
    text: str = ""
    tool_call_index: int | None = None
    tool_call_id: str | None = None
    tool_name: str | None = None
    arguments_delta: str = ""
    response: LLMResponse | None = None

T = TypeVar("T", bound=BaseModel)

class StructuredResult(BaseModel, Generic[T]):
    value: T
    raw_content: str
    attempts: int = 1
    repaired: bool = False
    usage: TokenUsage = Field(default_factory=TokenUsage)
