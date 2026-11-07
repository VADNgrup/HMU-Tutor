import json
from collections.abc import Sequence
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models.clinical.assessment_result import CriterionLevel, LearnerSelfAssessment
from pipelines import BasePipeline, PipelineResult, PipelineState, run_step
from services.llm.client import LLMClient
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .contracts import FeedbackActionPlanOutput
from .prompts.vi.feedback_action_plan import FEEDBACK_ACTION_PLAN_SYSTEM_PROMPT

class FeedbackActionPlanPipeline(BasePipeline):
    name = "mini_cex_feedback_action_plan"

    def __init__(
        self,
        llm: LLMClient,
        criterion_levels: Sequence[CriterionLevel],
        self_assessment: LearnerSelfAssessment,
        *, assessment_label: str = "Mini-CEX",
    ) -> None:
        if not criterion_levels:
            raise ValueError("Feedback requires at least one criterion score")
        criterion_codes = [item.criterion_code for item in criterion_levels]
        if len(criterion_codes) != len(set(criterion_codes)):
            raise ValueError("Criterion scores contain duplicate criterion codes")

        self._assessment_label = assessment_label
        self._llm = llm
        self._criterion_levels = tuple(criterion_levels)
        self._self_assessment = self_assessment

    async def run(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        state = PipelineState()
        generated = await run_step(
            name="generate_feedback_action_plan",
            stream=stream,
            state=state,
            source=self.name,
            operation=lambda: self._llm.generate_structured(
                self._request(context), FeedbackActionPlanOutput
            ),
        )
        output = generated.value

        return PipelineResult(
            pipeline_name=self.name,
            public_output=output.model_dump(mode="json"),
            private_output={
                "structured_attempts": generated.attempts,
                "structured_repaired": generated.repaired,
                "usage": generated.usage.model_dump(),
            },
            steps=state.steps,
        )

    def _request(self, context: UnifiedContext) -> LLMRequest:
        payload = {
            "criterion_levels": [
                item.model_dump(
                    mode="json",
                    exclude={"interaction_ids"},
                    exclude_none=True,
                )
                for item in self._criterion_levels
            ],
            "self_assessment": self._self_assessment.model_dump(
                mode="json",
                exclude={"submitted_at"},
                exclude_none=True,
            ),
        }
        return LLMRequest(
            messages=[
                LLMMessage(
                    role=MessageRole.SYSTEM,
                    content=FEEDBACK_ACTION_PLAN_SYSTEM_PROMPT.replace("Mini-CEX", self._assessment_label),
                ),
                LLMMessage(
                    role=MessageRole.USER,
                    content=json.dumps(payload, ensure_ascii=False),
                ),
            ],
            temperature=0.2,
            max_input_tokens=4000,
            max_tokens=256,
            timeout_seconds=240,
            metadata={"session_id": context.session_id, "pipeline": self.name},
        )
