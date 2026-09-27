import time
from collections.abc import Sequence

from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models import AssessmentCriterion
from pipelines import BasePipeline, PipelineResult, PipelineState, StepResult
from services.llm.client import LLMClient

from .context_builder import MiniCEXContextBuilder
from .contracts import (
    AssessorCaseView,
    CriterionEvaluationOutput,
    HiddenEvaluationOutput,
    InteractionTranscriptItem,
)
from .criterion_evaluator import CriterionEvaluator


class HiddenEvaluationPipeline(BasePipeline):
    name = "mini_cex_hidden_evaluation"

    def __init__(
        self,
        llm: LLMClient,
        assessor_case: AssessorCaseView,
        criteria: Sequence[AssessmentCriterion],
        transcript: Sequence[InteractionTranscriptItem],
    ) -> None:
        if not criteria:
            raise ValueError("Hidden evaluation requires at least one criterion")

        codes = [item.criterion_code for item in criteria]
        if len(codes) != len(set(codes)):
            raise ValueError("Rubric contains duplicate criterion codes")

        self._criteria = tuple(criteria)
        self._transcript = tuple(transcript)
        self._evaluator = CriterionEvaluator(
            llm=llm,
            assessor_case=assessor_case,
        )

    async def run(
        self,
        context: UnifiedContext,
        stream: StreamBus,
    ) -> PipelineResult:
        state = PipelineState()
        evaluations: list[CriterionEvaluationOutput] = []
        evaluation_metadata: list[dict] = []
        total = len(self._criteria)

        for index, criterion in enumerate(self._criteria, start=1):
            metadata = {
                "criterion_code": criterion.criterion_code,
                "index": index,
                "total": total,
            }
            started = time.perf_counter()
            await stream.step_started(
                "criterion_evaluation",
                source=self.name,
                metadata=metadata,
            )
            transcript = MiniCEXContextBuilder.build_criterion_evaluation_transcript(
                self._transcript,
                is_global=criterion.is_global,
            )
            evaluation, details = await self._evaluator.evaluate(
                criterion=criterion,
                transcript=transcript,
                session_id=context.session_id,
            )
            duration_ms = int((time.perf_counter() - started) * 1000)
            evaluations.append(evaluation)
            evaluation_metadata.append(
                {"criterion_code": criterion.criterion_code, **details}
            )
            state.steps.append(
                StepResult(
                    name="criterion_evaluation",
                    value=evaluation,
                    duration_ms=duration_ms,
                    metadata=metadata,
                )
            )
            await stream.step_completed(
                "criterion_evaluation",
                source=self.name,
                metadata={
                    **metadata,
                    "status": "completed",
                    "duration_ms": duration_ms,
                },
            )

        output = self._merge_and_validate(evaluations)
        return PipelineResult(
            pipeline_name=self.name,
            public_output={
                "status": "evaluation_completed",
                "completed": len(output.evaluations),
                "total": total,
            },
            private_output={
                "evaluations": [
                    item.model_dump(mode="json") for item in output.evaluations
                ],
                "criterion_runs": evaluation_metadata,
            },
            steps=state.steps,
        )

    def _merge_and_validate(
        self,
        completed: list[CriterionEvaluationOutput],
    ) -> HiddenEvaluationOutput:
        evaluation_by_code = {
            item.criterion_code: item for item in completed
        }
        if len(evaluation_by_code) != len(completed):
            raise ValueError("Duplicate criterion evaluations")

        expected_codes = {item.criterion_code for item in self._criteria}
        actual_codes = set(evaluation_by_code)
        missing = expected_codes - actual_codes
        unknown = actual_codes - expected_codes
        if missing:
            raise ValueError(
                f"Missing criterion evaluations: {sorted(missing)}"
            )
        if unknown:
            raise ValueError(
                f"Unknown criterion evaluations: {sorted(unknown)}"
            )

        return HiddenEvaluationOutput(
            evaluations=[
                evaluation_by_code[criterion.criterion_code]
                for criterion in self._criteria
            ]
        )
