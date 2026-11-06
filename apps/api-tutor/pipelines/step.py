from __future__ import annotations

import time
from collections.abc import Awaitable, Callable
from typing import Any, TypeVar

from core.stream_bus import StreamBus
from pipelines.base import PipelineState
from pipelines.result import StepResult

T = TypeVar("T")

StepFunction = Callable[[], Awaitable[T]]

async def run_step(
    *,
    name: str,
    stream: StreamBus,
    state: PipelineState,
    operation: StepFunction[T],
    source: str,
    metadata: dict[str, Any] | None = None,
) -> T:
    started = time.perf_counter()
    await stream.step_started(
        name,
        source=source,
        metadata=metadata,
    )
    try:
        value = await operation()
    except Exception as e:
        duration_ms = int ((time.perf_counter() - started) * 1000)

        await stream.step_completed(
            name,
            source=source,
            metadata={
                **(metadata or {}),
                "status": "failed",
                "duration_ms": duration_ms,
                "error_type": type(e).__name__,
            },
        )
        raise

    duration_ms = int ((time.perf_counter() - started) * 1000)
    state.steps.append(
        StepResult(
            name=name,
            value=value,
            duration_ms=duration_ms,
            metadata=metadata or {},
        )
    )
    await stream.step_completed(
        name,
        source=source,
        metadata={
            **(metadata or {}),
            "status": "completed",
            "duration_ms": duration_ms,
        },
    )

    return value