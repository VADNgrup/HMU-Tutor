from __future__ import annotations

from services.llm.client import LLMClient
from services.llm.types import (
    LLMRequest,
    LLMResponse,
    LLMStreamEventType,
)
from core.stream_bus import StreamBus

async def stream_llm_text(
    *,
    llm: LLMClient,
    request: LLMRequest,
    stream: StreamBus,
    source: str,
    step: str,
) -> LLMResponse:
    started_tool_calls: set[int] = set()
    completed_response: LLMResponse | None = None
    async for event in llm.stream(request):
        if event.type == LLMStreamEventType.TEXT_DELTA:
            await stream.content(
                event.text,
                source=source,
                step=step,
            )
        elif event.type == LLMStreamEventType.TOOL_CALL_DELTA:
            index = event.tool_call_index

            if index is not None and index not in started_tool_calls:
                started_tool_calls.add(index)

                await stream.tool_call_started(
                    event.tool_name or "unknown_tool",
                    source=source,
                    step=step,
                    metadata={
                        "tool_call_index": index,
                        "tool_call_id": event.tool_call_id,
                    },
                )
        elif event.type == LLMStreamEventType.COMPLETED:
            completed_response = event.response

    if completed_response is None:
        raise RuntimeError("LLM stream ended without a completed response")
    for tool_call in completed_response.tool_calls:
        await stream.tool_call_completed(
            tool_call.name,
            source=source,
            step=step,
            metadata={
                "tool_call_id": tool_call.id,
                "arguments": tool_call.arguments,
            },
        )

    return completed_response