from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
import time
from typing import Any

class StreamEventType(str, Enum):
    EXECUTION_STARTED = "execution_started"
    STEP_START = "step_start"
    STEP_COMPLETED = "step_completed"
    CONTENT = "content" #
    TOOL_CALL_START = "tool_call_start"
    TOOL_CALL_COMPLETED = "tool_call_completed"
    RESULT = "result"
    WARNING = "warning"
    ERROR = "error"
    DONE = "done"

@dataclass
class StreamEvent:
    type: StreamEventType
    event_id: str = ""
    source: str = ""
    step: str = ""
    content: str = ""
    metadata: dict[str, Any] = field(default_factory=dict)
    session_id: str = ""
    execution_id: str = ""
    seq: int = 0
    timestamp: float = field(default_factory=time.time)

    def to_dict(self) -> dict[str, Any]:
        return {
            "event_id": self.event_id,
            "type": self.type.value,
            "source": self.source,
            "step": self.step,
            "content": self.content,
            "metadata": self.metadata,
            "session_id": self.session_id,
            "execution_id": self.execution_id,
            "seq": self.seq,
            "timestamp": self.timestamp,
        }