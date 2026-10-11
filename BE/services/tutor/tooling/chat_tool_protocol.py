from __future__ import annotations
from dataclasses import dataclass, field
from typing import Any, Protocol
from pydantic import BaseModel, ConfigDict, Field
from models.tutor.chat_message import Citation

@dataclass(frozen=True)
class ToolDefinition:
    name: str
    description: str
    parameters: dict[str, Any] = field(
        default_factory=lambda: {
            "type": "object", 
            "properties": {}, 
            "additionalProperties": False,
        }
    )
    def to_openai_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.parameters,
            },
        }
    
class ToolExecutionContext(BaseModel):
    model_config = ConfigDict(arbitrary_types_allowed=True, extra="forbid")

    actor_user_id: str
    actor_role: str
    conversation_id: str
    execution_id: str
    request_id: str | None = None
    language: str = "vi"
    db: Any = Field(exclude=True, repr=False)

class ToolResult(BaseModel):
    content: str
    citations: list[Citation] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)
    success: bool = True

class TutorChatTool(Protocol):
    name: str

    def get_definition(self) -> ToolDefinition:
        """Return the schema shown to the model."""

    def get_arguments_schema(self) -> type[BaseModel]:
        """Return the Pydantic schema used to validate model supplied args."""

    async def authorize(self, context: ToolExecutionContext) -> bool:
        """Apply resource level authorization after role allowlist checks."""

    async def execute(
        self,
        *,
        arguments: dict[str, Any],
        context: ToolExecutionContext,
    ) -> ToolResult:
        """Execute after the application has validated tool name and arguments."""
