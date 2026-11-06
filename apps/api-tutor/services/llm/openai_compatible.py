from services.llm.provider import LLMProvider
from services.llm.types import (
    LLMMessage,
    LLMResponse,
    LLMRequest,
    LLMStreamEvent,
    LLMStreamEventType,
    MessageRole,
    ResponseFormat,
    ResponseFormatType,
    ToolCall,
    TokenUsage,
)
from services.llm.config import LLMConfig
from services.llm.errors import LLMCapabilityError, LLMInvalidResponseError
from collections.abc import AsyncIterator
from openai import AsyncOpenAI
import json
import time

class OpenAICompatibleProvider(LLMProvider):
    def __init__(self, config: LLMConfig):
        self.config = config
        self.client = AsyncOpenAI(
            base_url=config.base_url,
            api_key=config.api_key,
            timeout=config.timeout_seconds,
            max_retries=config.max_retries,
        )

    async def generate(self, request: LLMRequest) -> LLMResponse:
        if request.tools and not self.config.capabilities.supports_tools:
            raise LLMCapabilityError("The configured model does not support native tool calling")
        started = time.perf_counter()
        response = await self.client.chat.completions.create(
            **self._build_payload(request, stream=False)
        )
        choice = response.choices[0]
        message = choice.message
        tool_calls = [
            ToolCall(
                id=item.id,
                name=item.function.name,
                arguments=self._parse_arguments(item.function.arguments),
            ) for item in (message.tool_calls or [])
        ]
        usage = response.usage
        return LLMResponse(
            content=message.content or "",
            tool_calls=tool_calls,
            finish_reason=choice.finish_reason,
            usage=TokenUsage(
                prompt_tokens=getattr(usage, "prompt_tokens", 0) or 0,
                completion_tokens=getattr(usage, "completion_tokens", 0) or 0,
                total_tokens=getattr(usage, "total_tokens", 0) or 0,
            ),
            model=response.model or self.config.model,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )

    async def stream(self, request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
        if not self.config.capabilities.supports_streaming:
            raise LLMCapabilityError("The configured model does not support streaming")
        if request.tools and not self.config.capabilities.supports_tools:
            raise LLMCapabilityError("The configured model does not support native tool calling")

        started = time.perf_counter()
        stream = await self.client.chat.completions.create(
            **self._build_payload(request, stream=True)
        )
        content_parts: list[str] = []
        tool_parts: dict[int, dict[str, str]] = {}
        finish_reason: str | None = None
        usage = TokenUsage()
        model = self.config.model

        async for chunk in stream:
            model = getattr(chunk, "model", None) or model
            chunk_usage = getattr(chunk, "usage", None)
            if chunk_usage is not None:
                usage = TokenUsage(
                    prompt_tokens=getattr(chunk_usage, "prompt_tokens", 0) or 0,
                    completion_tokens=getattr(chunk_usage, "completion_tokens", 0) or 0,
                    total_tokens=getattr(chunk_usage, "total_tokens", 0) or 0,
                )

            choices = getattr(chunk, "choices", None) or []
            if not choices:
                continue
            choice = choices[0]
            finish_reason = getattr(choice, "finish_reason", None) or finish_reason
            delta = choice.delta

            if delta.content:
                content_parts.append(delta.content)
                yield LLMStreamEvent(
                    type=LLMStreamEventType.TEXT_DELTA,
                    text=delta.content,
                )

            for item in (delta.tool_calls or []):
                index = item.index
                state = tool_parts.setdefault(
                    index,
                    {"id": "", "name": "", "arguments": ""},
                )
                if item.id:
                    state["id"] = item.id
                function = item.function
                if function:
                    if function.name:
                        state["name"] = function.name
                    arguments_delta = function.arguments or ""
                    state["arguments"] += arguments_delta
                    yield LLMStreamEvent(
                        type=LLMStreamEventType.TOOL_CALL_DELTA,
                        tool_call_index=index,
                        tool_call_id=state["id"] or None,
                        tool_name=state["name"] or None,
                        arguments_delta=arguments_delta,
                    )

        tool_calls = [
            ToolCall(
                id=part["id"] or f"tool_call_{index}",
                name=part["name"],
                arguments=self._parse_arguments(part["arguments"]),
            )
            for index, part in sorted(tool_parts.items())
        ]
        response = LLMResponse(
            content="".join(content_parts),
            tool_calls=tool_calls,
            finish_reason=finish_reason,
            usage=usage,
            model=model,
            latency_ms=int((time.perf_counter() - started) * 1000),
        )
        yield LLMStreamEvent(
            type=LLMStreamEventType.COMPLETED,
            response=response,
        )

    async def health_check(self) -> bool:
        try:
            await self.client.models.list()
            return True
        except Exception:
            return False

    async def close(self) -> None:
        await self.client.close()

    def _build_payload(self, request, *, stream: bool) -> dict[str, object]:
        payload: dict[str, object] = {
            "model": self.config.model,
            "messages": [
                self._serialize_message(message) for message in request.messages
            ],
            "stream": stream,
        }
        if request.temperature is not None:
            payload["temperature"] = request.temperature

        if request.max_tokens is not None:
            payload["max_tokens"] = request.max_tokens

        if request.timeout_seconds is not None:
            payload["timeout"] = request.timeout_seconds

        if request.stop:
            payload["stop"] = request.stop

        if request.tools:
            payload["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": tool.name,
                        "description": tool.description,
                        "parameters": tool.parameters,
                    },
                }
                for tool in request.tools
            ]

        if request.tool_choice is not None:
            payload["tool_choice"] = request.tool_choice

        if request.response_format is not None:
            payload["response_format"] = self._serialize_response_format(
                request.response_format
            )

        return payload

    @staticmethod
    def _serialize_message(message: LLMMessage) -> dict[str, object]:
        payload: dict[str, object] = {"role": message.role.value}
        if message.content is not None:
            payload["content"] = message.content
        elif message.role == MessageRole.ASSISTANT and message.tool_calls:
            payload["content"] = None

        if message.tool_calls:
            payload["tool_calls"] = [
                {
                    "id": call.id,
                    "type": "function",
                    "function": {
                        "name": call.name,
                        "arguments": json.dumps(call.arguments, ensure_ascii=False),
                    },
                }
                for call in message.tool_calls
            ]
        if message.tool_call_id is not None:
            payload["tool_call_id"] = message.tool_call_id
        if message.name is not None:
            payload["name"] = message.name
        return payload

    @staticmethod
    def _serialize_response_format(response_format: ResponseFormat) -> dict[str, object]:
        if response_format.type == ResponseFormatType.TEXT:
            return {"type": "text"}
        if response_format.type == ResponseFormatType.JSON_OBJECT:
            return {"type": "json_object"}
        if not response_format.name or response_format.schema_ is None:
            raise ValueError("JSON schema response format requires name and schema")
        return {
            "type": "json_schema",
            "json_schema": {
                "name": response_format.name,
                "schema": response_format.schema_,
                "strict": True,
            },
        }

    @staticmethod
    def _parse_arguments(raw: str | None) -> dict[str, object]:
        if not raw:
            return {}

        try:
            value = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise LLMInvalidResponseError(
                f"Invalid tool arguments: {exc}"
            ) from exc

        if not isinstance(value, dict):
            raise LLMInvalidResponseError(
                "Tool arguments must be a JSON object"
            )

        return value
