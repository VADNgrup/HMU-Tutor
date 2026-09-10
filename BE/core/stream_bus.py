from __future__ import annotations

import asyncio
import json
from collections import deque
from contextlib import asynccontextmanager
from typing import Any, AsyncGenerator, AsyncIterator
from uuid import uuid4
from core.stream import StreamEvent, StreamEventType

class StreamBus:

    def __init__(
        self,
        *,
        session_id: str = "",
        execution_id: str = "",
        history_limit: int = 500,
    ) -> None:
        if history_limit <= 0:
            raise ValueError("history_limit must be greater than zero")

        self.session_id = session_id
        self.execution_id = execution_id
        self._subscribers: list[asyncio.Queue[StreamEvent | None]] = []
        self._history: deque[StreamEvent] = deque(maxlen=history_limit)
        self._seq = 0
        self._closed = False

    @property
    def closed(self) -> bool:
        return self._closed

    @property
    def last_seq(self) -> int:
        return self._seq

    async def publish(self, event: StreamEvent) -> bool:
        if self._closed:
            return False

        self._seq += 1
        event.event_id = event.event_id or uuid4().hex
        event.seq = self._seq
        event.session_id = self.session_id
        event.execution_id = self.execution_id
        self._history.append(event)

        for queue in tuple(self._subscribers):
            queue.put_nowait(event)

        return True

    async def subscribe(
        self,
        *,
        after_seq: int = 0,
    ) -> AsyncIterator[StreamEvent]:
        queue: asyncio.Queue[StreamEvent | None] = asyncio.Queue()
        self._subscribers.append(queue)
        replay_events = [
            event for event in list(self._history) if event.seq > after_seq
        ]
        try:
            for event in replay_events:
                yield event
            if self._closed and queue.empty():
                return
            while True:
                event = await queue.get()
                if event is None:
                    return
                yield event
        finally:
            if queue in self._subscribers:
                self._subscribers.remove(queue)

    async def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        for queue in tuple(self._subscribers):
            queue.put_nowait(None)

    # ---------- Producer helpers ----------
    
    @asynccontextmanager
    async def step(
        self,
        name: str,
        *,
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> AsyncGenerator[None, None]:
        await self.step_started(name, source=source, metadata=metadata)
        try:
            yield
        finally:
            await self.step_completed(name, source=source, metadata=metadata)

    async def execution_started(
        self,
        *,
        source: str = "runtime",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.EXECUTION_STARTED,
            source=source,
            metadata=metadata or {},
        ))

    async def step_started(
        self,
        step: str,
        *,
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.STEP_START,
            source=source,
            step=step,
            metadata=metadata or {},
        ))

    async def step_completed(
        self,
        step: str,
        *,
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.STEP_COMPLETED,
            source=source,
            step=step,
            metadata=metadata or {},
        ))

    async def content(
        self,
        text: str,
        *,
        step: str = "",
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.CONTENT,
            source=source,
            step=step,
            content=text,
            metadata=metadata or {},
        ))

    async def tool_call_started(
        self,
        tool_name: str,
        *,
        step: str = "",
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.TOOL_CALL_START,
            source=source,
            step=step,
            content=tool_name,
            metadata=metadata or {},
        ))

    async def tool_call_completed(
        self,
        tool_name: str,
        *,
        step: str = "",
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.TOOL_CALL_COMPLETED,
            source=source,
            step=step,
            content=tool_name,
            metadata=metadata or {},
        ))

    async def warning(
        self,
        message: str,
        *,
        step: str = "",
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.WARNING,
            source=source,
            step=step,
            content=message,
            metadata=metadata or {},
        ))

    async def result(
        self,
        content: str = "",
        *,
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.RESULT,
            source=source,
            content=content,
            metadata=metadata or {},
        ))

    async def error(
        self,
        message: str,
        *,
        step: str = "",
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.ERROR,
            source=source,
            step=step,
            content=message,
            metadata=metadata or {},
        ))

    async def done(
        self,
        *,
        source: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> None:
        await self.publish(StreamEvent(
            type=StreamEventType.DONE,
            source=source,
            metadata=metadata or {"status": "completed"},
        ))

    # ---------- Consumer helper ----------

    @staticmethod
    def event_to_json(event: StreamEvent) -> str:
        return json.dumps(event.to_dict(), ensure_ascii=False)
