from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Protocol

from core.context import UnifiedContext
from core.stream_bus import StreamBus
from pipelines.result import PipelineResult
from runtime.execution import Execution
from runtime.execution_manager import (
    ExecutionManager,
    ExecutionRunner,
)


class Capability(Protocol):
    name: str

    async def execute(
        self,
        context: UnifiedContext,
        stream: StreamBus,
    ) -> PipelineResult:
        ...

class CapabilityNotFoundError(ValueError):
    pass

class ExecutionOrchestrator:
    def __init__(
        self,
        *,
        execution_manager: ExecutionManager,
        capabilities: dict[str, Capability],
    ) -> None:
        self._execution_manager = execution_manager
        self._capabilities = capabilities

    async def start(
        self,
        *,
        context: UnifiedContext,
        idempotency_key: str | None = None,
    ) -> Execution:
        capability_name = context.active_capability or ""
        capability = self._capabilities.get(capability_name)

        if capability is None:
            raise CapabilityNotFoundError(f"Unknown capability: {capability_name}")

        async def runner(
            execution_context: UnifiedContext,
            stream: StreamBus,
        ) -> PipelineResult:
            return await capability.execute(
                execution_context,
                stream,
            )

        return await self._execution_manager.start(
            context=context,
            capability_name=capability_name,
            runner=runner,
            idempotency_key=idempotency_key,
        )