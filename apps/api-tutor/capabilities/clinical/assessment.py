from typing import Protocol
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models import AssessmentType
from pipelines.result import PipelineResult
from services.clinical import assessment_session_service
from services.llm.client import LLMClient
from .mini_cex import MiniCEXCapability
from .cbd import CBDCapability

class AssessmentHandler(Protocol):
    async def execute(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        ...

class ClinicalAssessmentCapability:
    name = "clinical_assessment"

    def __init__(
        self,
        llm: LLMClient | None = None,
        *,
        handlers: dict[AssessmentType, AssessmentHandler] | None = None,
    ) -> None:
        if handlers is not None:
            self._handlers = dict(handlers)
        else:
            if llm is None:
                from services.llm.dependencies import get_llm_client
                llm = get_llm_client("default")
            self._handlers = {
                AssessmentType.MINI_CEX: MiniCEXCapability(llm),
                AssessmentType.CBD: CBDCapability(llm),
            }

    async def execute(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        session = await assessment_session_service.get_session(context.session_id)
        handler = self._handlers.get(session.assessment_type)
        if handler is None:
            raise ValueError(f"Assessment type is not implemented: {session.assessment_type.value}")
        return await handler.execute(context, stream)
