from abc import ABC, abstractmethod
from services.llm.types import LLMResponse, LLMRequest, LLMStreamEvent
from collections.abc import AsyncIterator

class LLMProvider(ABC):
    @abstractmethod
    async def generate(
        self,
        request: LLMRequest,
    ) -> LLMResponse:
        ...

    @abstractmethod
    def stream(
        self,
        request: LLMRequest,
    ) -> AsyncIterator[LLMStreamEvent]:
        ...

    @abstractmethod
    async def close(self) -> None:
        ...

    @abstractmethod
    async def health_check(self) -> bool:
        ...
