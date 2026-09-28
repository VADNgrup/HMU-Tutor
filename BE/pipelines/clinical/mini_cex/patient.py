from typing import Any, Iterable
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models.clinical.enums import InteractionActor, InteractionType
from pipelines import BasePipeline, PipelineResult, PipelineState, run_step, stream_llm_text
from services.llm.client import LLMClient
from services.llm.types import LLMMessage, MessageRole, LLMRequest
from .contracts import PatientCaseView
from .prompts.vi.patient_encounter import PATIENT_SYSTEM_PROMPT, START_ENCOUNTER_INSTRUCTION

class PatientEncounterPipeline(BasePipeline):
    name = "mini_cex_patient_encounter"
    _GENERATE_STEP = "generate_patient_response"

    def __init__(self, llm: LLMClient, patient_case: PatientCaseView) -> None:
        self._llm = llm
        self._patient_case = patient_case

    async def run(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        state = PipelineState()

        async def generate_response():
            return await stream_llm_text(
                llm=self._llm,
                request=LLMRequest(
                    messages=self._build_messages(context),
                    max_input_tokens=3000,
                    max_tokens=256,
                    timeout_seconds=60,
                ),
                stream=stream,
                source=self.name,
                step=self._GENERATE_STEP,
            )

        response = await run_step(
            name=self._GENERATE_STEP,
            stream=stream,
            state=state,
            operation=generate_response,
            source=self.name,
        )

        return PipelineResult(
            pipeline_name=self.name,
            public_output={
                "actor": InteractionActor.AI_PATIENT,
                "interaction_type": InteractionType.MESSAGE,
                "content": response.content,
            },
            private_output={
                "model": response.model,
                "usage": response.usage.model_dump(),
                "finish_reason": response.finish_reason,
            },
            steps=state.steps,
        )

    def _build_messages(self, context: UnifiedContext) -> list[LLMMessage]:
        history = self._normalize_history(context.conversation_history)
        messages = [
            LLMMessage(
                role=MessageRole.SYSTEM,
                content=PATIENT_SYSTEM_PROMPT.format(case_data=self._patient_case.model_dump_json(exclude_none=True)),
            ),
            *history,
        ]

        user_message = (context.user_message or "").strip()
        if not user_message:
            messages.append(
                LLMMessage(
                    role=MessageRole.USER,
                    content=START_ENCOUNTER_INSTRUCTION,
                )
            )
        elif not self._ends_with_user_message(history, user_message):
            messages.append(
                LLMMessage(role=MessageRole.USER, content=user_message)
            )
        return messages

    @staticmethod
    def _normalize_history(history: Iterable[LLMMessage | dict[str, Any]]) -> list[LLMMessage]:
        return [
            message
            if isinstance(message, LLMMessage)
            else LLMMessage.model_validate(message)
            for message in history
        ]

    @staticmethod
    def _ends_with_user_message(history: list[LLMMessage], content: str) -> bool:
        if not history:
            return False

        last_message = history[-1]
        return (
            last_message.role == MessageRole.USER
            and last_message.content.strip() == content
        )
