from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

from core.context import UnifiedContext
from core.stream_bus import StreamBus
from pipelines.result import PipelineResult, StepResult

@dataclass
class PipelineState:
    data: dict[str, Any] = field(default_factory=dict)
    steps: list[StepResult[Any]] = field(default_factory=list)

    def set(self, key: str, value: Any) -> None:
        self.data[key] = value

    def get(self, key: str, default: Any = None) -> Any:
        return self.data.get(key, default)

class BasePipeline(ABC):
    name: str

    @abstractmethod
    async def run(
        self,
        context: UnifiedContext,
        stream: StreamBus,
    ) -> PipelineResult:
        ...