import json
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field
from models.clinical.case_minicex_config import CaseAction
from services.llm.client import LLMClient
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .prompts.vi.action_parser import ACTION_PARSER_SYSTEM_PROMPT

PARSER_VERSION = "clinical-actions-v1"

class ParsedAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action_code: str | None
    intent: Literal["REQUEST", "DEFER", "NEGATE", "MENTION", "UNCLEAR"]
    qualifiers: dict[str, str] = Field(default_factory=dict)
    source_text: str = Field(min_length=1)

class ParsedActions(BaseModel):
    model_config = ConfigDict(extra="forbid")
    actions: list[ParsedAction] = Field(max_length=8)

async def parse_actions(llm: LLMClient, message: str, catalog: list[CaseAction]) -> ParsedActions:
    if not message.strip() or len(message) > 4000:
        raise ValueError("Content is not over 4000")
    response = await llm.generate_structured(
        LLMRequest(messages=[
            LLMMessage(role=MessageRole.SYSTEM, content=ACTION_PARSER_SYSTEM_PROMPT.format(
                catalog=json.dumps([
                    a.model_dump(include={"action_code", "type", "name", "aliases", "description", "qualifiers"})
                    for a in catalog
                ], ensure_ascii=False))),
            LLMMessage(role=MessageRole.USER, content=message),
        ], max_input_tokens=3000, max_tokens=512, timeout_seconds=90),
        ParsedActions, max_attempts=1,
    )
    if any(a.source_text not in message for a in response.value.actions):
        raise ValueError("source_text must not be changed")
    return response.value
