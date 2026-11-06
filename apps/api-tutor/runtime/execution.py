from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum

from core.context import UnifiedContext
from core.stream_bus import StreamBus
from pipelines.result import PipelineResult

def utc_now() -> datetime:
    return datetime.now(timezone.utc)

class ExecutionStatus(str, Enum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"

@dataclass
class Execution:
    execution_id: str
    session_id: str
    capability_name: str
    action: str
    context: UnifiedContext
    stream: StreamBus
    status: ExecutionStatus = ExecutionStatus.PENDING
    task: asyncio.Task[None] | None = None
    result: PipelineResult | None = None
    error_message: str | None = None
    idempotency_key: str | None = None
    created_at: datetime = field(default_factory=utc_now)
    started_at: datetime | None = None
    finished_at: datetime | None = None

@dataclass(frozen=True)
class ExecutionSnapshot:
    execution_id: str
    session_id: str
    capability_name: str
    action: str
    status: ExecutionStatus
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None

    @classmethod
    def from_execution(cls, execution: Execution) -> "ExecutionSnapshot":
        return cls(
            execution_id=execution.execution_id,
            session_id=execution.session_id,
            capability_name=execution.capability_name,
            action=execution.action,
            status=execution.status,
            created_at=execution.created_at,
            started_at=execution.started_at,
            finished_at=execution.finished_at,
        )