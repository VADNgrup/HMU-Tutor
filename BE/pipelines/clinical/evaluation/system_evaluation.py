import hashlib
import json
import time
from collections.abc import Awaitable, Callable
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models import AssessmentCriterion, CriterionLevelStatus
from pipelines import BasePipeline, PipelineResult, StepResult
from .contracts import EvaluationInput, EvaluationOutput, CriterionDecision, CriterionEvaluation, CriterionInput
from .validation import validate_criterion_input, validate_decision

PrepareCriterion = Callable[[EvaluationInput, AssessmentCriterion], Awaitable[CriterionInput]]
DecisionValidator = Callable[[CriterionDecision], CriterionDecision]
EvaluateCriterion = Callable[[CriterionInput, DecisionValidator], Awaitable[CriterionDecision]]

class SystemEvaluationPipeline(BasePipeline):
    name = "system_evaluation"

    def __init__(
        self,
        snapshot: EvaluationInput,
        *,
        prepare: PrepareCriterion,
        evaluate: EvaluateCriterion,
    ) -> None:
        self._snapshot = EvaluationInput.model_validate(snapshot.model_dump()).model_copy(deep=True)
        self._prepare = prepare
        self._evaluate = evaluate
        serialized = json.dumps(self._snapshot.model_dump(mode="json"), sort_keys=True, ensure_ascii=False)
        self._fingerprint = hashlib.sha256(serialized.encode("utf-8")).hexdigest()

    async def run(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        snapshot = self._snapshot
        if context.session_id != snapshot.session_id:
            raise ValueError("Assessment session does not match execution context")
        evaluations = []
        steps = []
        for index, criterion in enumerate(snapshot.criteria, start=1):
            metadata = {"criterion_code": criterion.criterion_code, "index": index, "total": len(snapshot.criteria)}
            started = time.perf_counter()
            await stream.step_started("criterion_evaluation", source=self.name, metadata=metadata)
            packet = await self._prepare(snapshot.model_copy(deep=True), criterion.model_copy(deep=True))
            packet = CriterionInput.model_validate(packet.model_dump()).model_copy(deep=True)
            if packet.criterion != criterion:
                raise ValueError("Prepared criterion differs from pinned rubric")
            validate_criterion_input(snapshot, packet)

            def validator(value: CriterionDecision) -> CriterionDecision:
                return validate_decision(packet, value)

            if not packet.assessable:
                decision = CriterionDecision(status=CriterionLevelStatus.NOT_ASSESSABLE, comment=packet.limitation)
            else:
                decision = await self._evaluate(packet.model_copy(deep=True), validator)
            decision = validator(decision)
            evaluation = CriterionEvaluation(criterion_code=criterion.criterion_code, **decision.model_dump())
            evaluations.append(evaluation)
            duration_ms = int((time.perf_counter() - started) * 1000)
            steps.append(StepResult(
                name="criterion_evaluation", value=evaluation, duration_ms=duration_ms, metadata=metadata,
            ))

            await stream.step_completed(
                "criterion_evaluation", source=self.name,
                metadata={**metadata, "duration_ms": duration_ms},
            )

        output = EvaluationOutput(evaluations=evaluations)
        return PipelineResult(
            pipeline_name=self.name,
            public_output={"status": "evaluation_completed", "completed": len(evaluations), "total": len(snapshot.criteria)},
            private_output={
                **output.model_dump(mode="json"),
                "input_fingerprint": self._fingerprint,
                "rubric_id": snapshot.rubric_id,
                "rubric_version": snapshot.rubric_version,
                "input_revision": snapshot.input_revision,
                "policy_version": snapshot.policy_version,
            },
            steps=steps,
        )
