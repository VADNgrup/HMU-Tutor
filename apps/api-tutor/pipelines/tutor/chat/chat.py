from core.context import UnifiedContext
from core.stream_bus import StreamBus
from pipelines import BasePipeline, PipelineResult, PipelineState, run_step, stream_llm_text
from services.llm.client import LLMClient
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .prompts.vi.chat import CHAT_SYSTEM_PROMPT

class TutorChatPipeline(BasePipeline):
    name = "tutor_chat"
    _GENERATE_STEP = "generate_response"

    def __init__(self, llm: LLMClient):
        self._llm = llm

    async def run(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        state = PipelineState()

        async def generate_response():
            request = LLMRequest(
                messages=self._build_messages(context),
                max_input_tokens=max(1, self._llm.context_window - self._llm.default_max_tokens),
            )
            if self._llm.capabilities.supports_streaming:
                response = await stream_llm_text(
                    llm=self._llm, 
                    request=request, 
                    stream=stream,
                    source=self.name, 
                    step=self._GENERATE_STEP,
                )
            else:
                response = await self._llm.chat(request)
                await stream.content(response.content, source=self.name, step=self._GENERATE_STEP)
            if response.has_tool_calls or not response.content.strip():
                raise RuntimeError("Expected a non-empty text response")
            return response

        response = await run_step(
            name=self._GENERATE_STEP, 
            stream=stream, state=state,
            operation=generate_response, 
            source=self.name,
        )
        return PipelineResult(
            pipeline_name=self.name,
            public_output={"content": response.content},
            private_output={
                "model": response.model, 
                "usage": response.usage.model_dump(),
                "finish_reason": response.finish_reason, 
                "llm_response": response,
            },
            steps=state.steps,
        )

    def _build_messages(self, context: UnifiedContext) -> list[LLMMessage]:
        return [
            LLMMessage(role=MessageRole.SYSTEM, content=CHAT_SYSTEM_PROMPT),
            *[LLMMessage.model_validate(item) for item in context.conversation_history],
            LLMMessage(role=MessageRole.USER, content=context.user_message),
        ]
