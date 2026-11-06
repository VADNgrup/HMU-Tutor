from services.llm.config import LLMConfig
from services.llm.provider import LLMProvider
from services.llm.types import LLMRequest, LLMResponse, LLMStreamEvent, StructuredResult, MessageRole, ResponseFormat, ResponseFormatType, LLMMessage, TokenUsage
from services.llm.structured_output import StructuredOutputParser
from services.llm.errors import LLMCapabilityError, LLMInputTooLargeError, StructuredOutputError
from collections.abc import AsyncIterator, Callable
from typing import TypeVar
from pydantic import BaseModel
import asyncio
import json
import math

T = TypeVar("T", bound=BaseModel)

class LLMClient:
    def __init__(self, provider: LLMProvider, config: LLMConfig, parser: StructuredOutputParser):
        self._provider = provider
        self._config = config
        self._parser = parser
        self._semaphore = asyncio.Semaphore(config.max_concurrency)

    @property
    def capabilities(self):
        return self._config.capabilities

    @property
    def context_window(self) -> int:
        return self._config.context_window

    @property
    def default_max_tokens(self) -> int:
        return self._config.default_max_tokens
    
    async def chat(self, request: LLMRequest) -> LLMResponse:
        prepared = self._apply_defaults(request)
        self._validate_input_budget(prepared)
        async with self._semaphore:
            return await self._provider.generate(prepared)

    async def stream(self, request: LLMRequest) -> AsyncIterator[LLMStreamEvent]:
        if not self._config.capabilities.supports_streaming:
            raise LLMCapabilityError("The configured model does not support streaming")
        prepared = self._apply_defaults(request)
        self._validate_input_budget(prepared)
        async with self._semaphore:
            async for event in self._provider.stream(prepared):
                yield event

    async def generate_structured(
        self,
        request: LLMRequest,
        output_schema: type[T],
        *,
        validator: Callable[[T], T] | None = None,
        max_attempts: int = 2,
    ) -> StructuredResult[T]:
        if max_attempts < 1:
            raise ValueError("max_attempts must be greater than zero")

        current_request = self._prepare_structured_request(
            request,
            output_schema,
        )
        last_error: StructuredOutputError | ValueError | None = None
        last_content = ""
        total_usage = TokenUsage()
        for attempt in range(1, max_attempts + 1):
            response = await self.chat(current_request)
            last_content = response.content
            total_usage = TokenUsage(
                prompt_tokens=total_usage.prompt_tokens + response.usage.prompt_tokens,
                completion_tokens=total_usage.completion_tokens + response.usage.completion_tokens,
                total_tokens=total_usage.total_tokens + response.usage.total_tokens,
            )
            try:
                value = self._parser.parse(
                    response.content,
                    output_schema,
                )
                if validator is not None:
                    value = validator(value)
                return StructuredResult(
                    value=value,
                    raw_content=response.content,
                    attempts=attempt,
                    repaired=attempt > 1,
                    usage=total_usage,
                )
            except (StructuredOutputError, ValueError) as e:
                last_error = e
                if attempt == max_attempts:
                    break
                correction = self._parser.correction_message(
                    output_schema,
                    response.content,
                    e,
                )
                current_request = current_request.model_copy(deep=True)
                current_request.messages.extend([
                    LLMMessage(
                        role=MessageRole.ASSISTANT,
                        content=response.content,
                    ),
                    LLMMessage(
                        role=MessageRole.USER,
                        content=correction,
                    ),
                ])

        raise StructuredOutputError(
            str(last_error or "Structured output failed"),
            raw_content=(last_error.raw_content if isinstance(last_error, StructuredOutputError) else last_content),
            attempts=max_attempts,
        )

    def _apply_defaults(self, request: LLMRequest) -> LLMRequest:
        return request.model_copy(
            update={
                "temperature": (
                    request.temperature
                    if request.temperature is not None
                    else self._config.default_temperature
                ),
                "max_tokens": (
                    request.max_tokens
                    if request.max_tokens is not None
                    else self._config.default_max_tokens
                ),
            },
            deep=True,
        )

    def _prepare_structured_request(self, request: LLMRequest, schema: type[BaseModel]) -> LLMRequest:
        prepared = request.model_copy(deep=True)

        if self._config.capabilities.supports_json_schema:
            prepared.response_format = ResponseFormat(
                type=ResponseFormatType.JSON_SCHEMA,
                name=schema.__name__,
                schema=schema.model_json_schema(),
            )
        elif self._config.capabilities.supports_json_object:
            prepared.response_format = ResponseFormat(
                type=ResponseFormatType.JSON_OBJECT,
            )
            prepared.messages.append(
                LLMMessage(
                    role=MessageRole.USER,
                    content=(
                        "Trả về duy nhất một JSON object hợp lệ theo JSON Schema sau:\n"
                        f"{json.dumps(schema.model_json_schema(), ensure_ascii=False)}\n"
                        "Không dùng markdown fence và không thêm giải thích ngoài JSON."
                    ),
                )
            )
        else:
            prepared.messages.append(
                LLMMessage(
                    role=MessageRole.USER,
                    content=(
                        "Trả về duy nhất JSON hợp lệ theo schema sau:\n"
                        f"{schema.model_json_schema()}"
                    ),
                )
            )

        return prepared

    def _validate_input_budget(self, request: LLMRequest) -> None:
        if request.max_input_tokens is None:
            return

        serialized = json.dumps(
            {
                "messages": [
                    message.model_dump(mode="json", exclude_none=True)
                    for message in request.messages
                ],
                "tools": [
                    tool.model_dump(mode="json", exclude_none=True)
                    for tool in request.tools
                ],
                "response_format": (
                    request.response_format.model_dump(
                        mode="json",
                        by_alias=True,
                        exclude_none=True,
                    )
                    if request.response_format
                    else None
                ),
            },
            ensure_ascii=False,
        )
        estimated_tokens = math.ceil(len(serialized.encode("utf-8")) / 4)
        if estimated_tokens > request.max_input_tokens:
            raise LLMInputTooLargeError(estimated_tokens=estimated_tokens, max_input_tokens=request.max_input_tokens)

    async def health_check(self) -> bool:
        return await self._provider.health_check()

    async def close(self) -> None:
        await self._provider.close()
