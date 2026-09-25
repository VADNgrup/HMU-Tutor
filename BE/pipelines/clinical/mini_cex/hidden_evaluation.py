import json
from collections.abc import Sequence
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models import AssessmentCriterion, CriterionScoreStatus, InteractionActor
from pipelines import BasePipeline, PipelineResult, PipelineState, run_step
from services.llm.client import LLMClient
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .contracts import AssessorCaseView, HiddenEvaluationOutput, InteractionTranscriptItem
from .prompts.vi.hidden_evaluation import HIDDEN_EVALUATION_SYSTEM_PROMPT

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
        criterion_codes = [item.criterion_code for item in criteria]
        if len(criterion_codes) != len(set(criterion_codes)):
            raise ValueError("Rubric contains duplicate criterion codes")

        self._llm = llm
        self._case = assessor_case
        self._criteria = tuple(criteria)
        self._transcript = tuple(transcript)

    async def run(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        state = PipelineState()
        generated = await run_step(
            name="evaluate_rubric",
            stream=stream,
            state=state,
            source=self.name,
            operation=lambda: self._llm.generate_structured(
                self._request(context), HiddenEvaluationOutput
            ),
        )
        output = self._validate_evaluations(generated.value)

        return PipelineResult(
            pipeline_name=self.name,
            public_output={"status": "evaluation_completed"},
            private_output={
                "evaluations": output.model_dump(mode="json")["evaluations"],
                "structured_attempts": generated.attempts,
                "structured_repaired": generated.repaired,
                "usage": generated.usage.model_dump(),
            },
            steps=state.steps,
        )

    def _request(self, context: UnifiedContext) -> LLMRequest:
        rubric_data = [
            {
                "criterion_code": item.criterion_code,
                "name": item.name,
                "description": item.description,
                "is_required": item.is_required,
                "is_global": item.is_global,
                "assessable_in_text": item.assessable_in_text,
                "evidence_requirements": [
                    requirement.model_dump(mode="json")
                    for requirement in item.evidence_requirements
                ],
                "levels": [
                    {
                        "level": level.level,
                        "label": level.label,
                        "descriptor": level.descriptor,
                    }
                    for level in item.levels
                ],
            }
            for item in self._criteria
        ]
        payload = {
            "case": self._case.model_dump(mode="json", exclude_none=True),
            "rubric": rubric_data,
            "transcript": [item.model_dump(mode="json") for item in self._transcript],
        }
        return LLMRequest(
            messages=[
                LLMMessage(
                    role=MessageRole.SYSTEM,
                    content=HIDDEN_EVALUATION_SYSTEM_PROMPT,
                ),
                LLMMessage(
                    role=MessageRole.USER,
                    content=json.dumps(payload, ensure_ascii=False),
                ),
            ],
            temperature=0,
            metadata={"session_id": context.session_id, "pipeline": self.name},
        )

    def _validate_evaluations(self, output: HiddenEvaluationOutput) -> HiddenEvaluationOutput:
        criteria_by_code = {item.criterion_code: item for item in self._criteria}
        evaluations_by_code = {
            item.criterion_code: item for item in output.evaluations
        }
        if set(evaluations_by_code) != set(criteria_by_code):
            raise ValueError("Evaluation does not cover the complete rubric")

        learner_sequences = {
            item.sequence_number
            for item in self._transcript
            if item.source_type == InteractionActor.LEARNER
        }
        normalized = []
        for evaluation in output.evaluations:
            criterion = criteria_by_code[evaluation.criterion_code]
            evidence = list(dict.fromkeys(evaluation.evidence_sequence_numbers))
            if not set(evidence).issubset(learner_sequences):
                raise ValueError(
                    f"Criterion {evaluation.criterion_code} contains invalid evidence"
                )
            if not criterion.assessable_in_text:
                if evaluation.status != CriterionScoreStatus.NOT_ASSESSABLE:
                    raise ValueError(f"Criterion {evaluation.criterion_code} is not assessable in text")
                
                if evidence:
                    raise ValueError(f"Criterion {evaluation.criterion_code} must not cite evidence")
            
            elif evaluation.status == CriterionScoreStatus.ASSESSED:
                valid_levels = {item.level for item in criterion.levels}
                if evaluation.level not in valid_levels:
                    raise ValueError(f"Criterion {evaluation.criterion_code} has an invalid level")
                
                if not evidence:
                    raise ValueError(f"Criterion {evaluation.criterion_code} requires learner evidence")
                
            elif evidence:
                raise ValueError(f"Unassessed criterion {evaluation.criterion_code} must not cite evidence")
            normalized.append(evaluation.model_copy(update={"evidence_sequence_numbers": evidence}))

        return HiddenEvaluationOutput(evaluations=normalized)
