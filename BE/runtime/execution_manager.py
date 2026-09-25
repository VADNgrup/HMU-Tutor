from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from core.context import UnifiedContext
from core.stream import StreamEvent
from core.stream_bus import StreamBus
from pipelines.result import PipelineResult
from runtime.execution import (
    Execution,
    ExecutionSnapshot,
    ExecutionStatus,
)

logger = logging.getLogger(__name__)

ExecutionRunner = Callable[
    [UnifiedContext, StreamBus],
    Awaitable[PipelineResult],
]


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ExecutionNotFoundError(ValueError):
    pass


class ExecutionManager:

    def __init__(
        self,
        *,
        history_limit: int = 500,
    ) -> None:
        self._history_limit = history_limit
        self._executions: dict[str, Execution] = {}
        self._idempotency_index: dict[str, str] = {}
        self._lock = asyncio.Lock()

    async def start(
        self,
        *,
        context: UnifiedContext,
        capability_name: str,
        runner: ExecutionRunner,
        idempotency_key: str | None = None,
    ) -> Execution:
        async with self._lock:
            if idempotency_key:
                existing_id = self._idempotency_index.get(idempotency_key)
                if existing_id:
                    existing = self._executions.get(existing_id)
                    if existing:
                        return existing

            execution_id = str(uuid4())

            execution = Execution(
                execution_id=execution_id,
                session_id=context.session_id,
                capability_name=capability_name,
                action=context.action or "",
                context=context,
                stream=StreamBus(
                    session_id=context.session_id,
                    execution_id=execution_id,
                    history_limit=self._history_limit,
                ),
                idempotency_key=idempotency_key,
            )

            self._executions[execution_id] = execution

            if idempotency_key:
                self._idempotency_index[idempotency_key] = execution_id

            execution.task = asyncio.create_task(
                self._run(execution, runner),
                name=f"execution:{execution_id}",
            )
            return execution

    async def get(self, execution_id: str) -> Execution | None:
        async with self._lock:
            return self._executions.get(execution_id)

    async def get_by_idempotency_key(self, key: str) -> Execution | None:
            async with self._lock:
                execution_id = self._idempotency_index.get(key)
                return self._executions.get(execution_id) if execution_id else None
    
    async def get_snapshot(self, execution_id: str) -> ExecutionSnapshot:
        execution = await self.get(execution_id)

        if execution is None:
            raise ExecutionNotFoundError(f"Execution not found: {execution_id}")

        return ExecutionSnapshot.from_execution(execution)

    async def subscribe(
        self,
        execution_id: str,
        *,
        after_seq: int = 0,
    ) -> AsyncIterator[StreamEvent]:
        execution = await self.get(execution_id)
        if execution is None:
            raise ExecutionNotFoundError(f"Execution not found: {execution_id}")
        
        async for event in execution.stream.subscribe(after_seq=after_seq,):
            yield event

    async def cancel(self, execution_id: str) -> bool:
        execution = await self.get(execution_id)

        if execution is None:
            raise ExecutionNotFoundError(
                f"Execution not found: {execution_id}"
            )

        if execution.task is None or execution.task.done():
            return False

        execution.task.cancel()
        return True

    async def shutdown(self) -> None:
            async with self._lock:
                tasks = [
                    item.task for item in self._executions.values()
                    if item.task is not None and not item.task.done()
                ]
            for task in tasks:
                task.cancel()
            if tasks:
                await asyncio.gather(*tasks, return_exceptions=True)

    async def prune_completed(
        self,
        *,
        max_age_seconds: int = 300,
    ) -> int:
        cutoff = utc_now() - timedelta(seconds=max_age_seconds)
        removable_ids: list[str] = []

        async with self._lock:
            for execution_id, execution in self._executions.items():
                if (
                    execution.status
                    in {ExecutionStatus.SUCCEEDED, ExecutionStatus.FAILED, ExecutionStatus.CANCELLED}
                    and execution.finished_at
                    and execution.finished_at < cutoff
                ):
                    removable_ids.append(execution_id)

            for execution_id in removable_ids:
                execution = self._executions.pop(execution_id)
                if (execution.idempotency_key 
                    and self._idempotency_index.get(execution.idempotency_key) == execution_id):
                    self._idempotency_index.pop(execution.idempotency_key,None)

        return len(removable_ids)

    async def _run(
        self,
        execution: Execution,
        runner: ExecutionRunner,
    ) -> None:
        stream = execution.stream
        execution.status = ExecutionStatus.RUNNING
        execution.started_at = utc_now()

        try:
            await stream.execution_started(
                source="runtime",
                metadata={
                    "capability": execution.capability_name,
                    "action": execution.action,
                },
            )

            result = await runner(execution.context, stream)
            execution.result = result
            execution.status = ExecutionStatus.SUCCEEDED

            await stream.result(
                source="runtime",
                metadata={
                    "pipeline_name": result.pipeline_name,
                    "output": result.public_output,
                    "steps": [
                        {
                            "name": step.name,
                            "duration_ms": step.duration_ms,
                        }
                        for step in result.steps
                    ],
                },
            )
        except asyncio.CancelledError:
            execution.status = ExecutionStatus.CANCELLED
            execution.error_message = "Execution cancelled"
            await stream.error(
                "Execution cancelled",
                source="runtime",
                metadata={"status": "cancelled"},
            )
            raise
        except Exception as e:
            logger.exception(
                "Execution %s failed",
                execution.execution_id,
            )
            execution.status = ExecutionStatus.FAILED
            execution.error_message = str(e)
            await stream.error(
                "Execution failed",
                source="runtime",
                metadata={
                    "status": "failed",
                    "error_type": type(e).__name__,
                },
            )
        finally:
            execution.finished_at = utc_now()
            status = execution.status.value.lower()
            await stream.done(
                source="runtime",
                metadata={"status": status},
            )
            await stream.close()
            