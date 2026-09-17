from __future__ import annotations
from typing import Any
from dataclasses import dataclass, field

@dataclass
class Attachment:
    id: str = ""
    type: str = ""
    url: str = ""
    filename: str = ""
    mimetype: str = ""
    extracted_text: str = ""

@dataclass
class UnifiedContext:
    session_id: str = ""
    user_id: str = ""
    user_message: str = ""
    conversation_history: list[dict[str, Any]] = field(default_factory=list)
    active_capability: str | None = None
    action: str | None = None #
    attachments: list[Attachment] = field(default_factory=list)
    language: str = "vi"
    metadata: dict[str, Any] = field(default_factory=dict)
