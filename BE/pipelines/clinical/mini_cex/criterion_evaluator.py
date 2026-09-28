import json
from collections.abc import Sequence

from models import AssessmentCriterion, CriterionScoreStatus, InteractionActor
from services.llm.client import LLMClient
from services.llm.errors import StructuredOutputError
from services.llm.types import LLMMessage, LLMRequest, MessageRole

from .contracts import (
    AssessorCaseView,
    CriterionEvaluationOutput,
    InteractionTranscriptItem,
    SingleCriterionEvaluationOutput,
)
from .prompts.vi.criterion_evaluation import CRITERION_EVALUATION_SYSTEM_PROMPT


class CriterionEvaluationError(ValueError):
    pass


class CriterionEvaluator:
    def __init__(
        self,
        *,
        llm: LLMClient,
        assessor_case: AssessorCaseView,
        max_attempts: int = 3,
    ) -> None:
        if max_attempts < 1:
            raise ValueError("max_attempts must be greater than zero")
        self._llm = llm
        self._case = assessor_case
        self._max_attempts = max_attempts

    async def evaluate(
        self,
        *,
        criterion: AssessmentCriterion,
        transcript: Sequence[InteractionTranscriptItem],
        session_id: str,
    ) -> tuple[CriterionEvaluationOutput, dict]:
        if not criterion.assessable_in_text:
            return (
                CriterionEvaluationOutput(
                    criterion_code=criterion.criterion_code,
                    status=CriterionScoreStatus.NOT_ASSESSABLE,
                ),
                {
                    "attempts": 0,
                    "repaired": False,
                    "fallback": False,
                    "usage": None,
                },
            )

        if not any(
            item.source_type == InteractionActor.LEARNER
            for item in transcript
        ):
            return self._not_observed_fallback(
                criterion=criterion,
                attempts=0,
                reason="no_learner_evidence_available",
            )

        try:
            generated = await self._llm.generate_structured(
                self._build_request(
                    criterion=criterion,
                    transcript=transcript,
                    session_id=session_id,
                ),
                SingleCriterionEvaluationOutput,
                validator=lambda output: self._validate(
                    criterion=criterion,
                    output=output,
                    transcript=transcript,
                ),
                max_attempts=self._max_attempts,
            )
        except StructuredOutputError as error:
            return self._not_observed_fallback(
                criterion=criterion,
                attempts=error.attempts,
                reason="invalid_structured_evaluation",
                error=error,
            )

        return (
            CriterionEvaluationOutput(
                criterion_code=criterion.criterion_code,
                **generated.value.model_dump(),
            ),
            {
                "attempts": generated.attempts,
                "repaired": generated.repaired,
                "fallback": False,
                "usage": generated.usage.model_dump(),
            },
        )

    @staticmethod
    def _not_observed_fallback(
        *,
        criterion: AssessmentCriterion,
        attempts: int,
        reason: str,
        error: StructuredOutputError | None = None,
    ) -> tuple[CriterionEvaluationOutput, dict]:
        metadata = {
            "attempts": attempts,
            "repaired": attempts > 1,
            "fallback": True,
            "fallback_reason": reason,
            "usage": None,
        }
        if error is not None:
            metadata["error_type"] = type(error).__name__
            metadata["error"] = str(error)

        return (
            CriterionEvaluationOutput(
                criterion_code=criterion.criterion_code,
                status=CriterionScoreStatus.NOT_OBSERVED,
            ),
            metadata,
        )

    def _build_request(
        self,
        *,
        criterion: AssessmentCriterion,
        transcript: Sequence[InteractionTranscriptItem],
        session_id: str,
    ) -> LLMRequest:
        payload = {
            "case_summary": (
                self._case.case_summary.model_dump(mode="json", exclude_none=True)
                if self._case.case_summary
                else None
            ),
            "expected_diagnoses": self._case.diagnoses,
            "physical_examinations": [
                item.model_dump(mode="json")
                for item in self._case.physical_examinations
            ],
            "investigations": [
                item.model_dump(mode="json")
                for item in self._case.investigations
            ],
            "criterion": {
                "name": criterion.name,
                "description": criterion.description,
                "evidence_requirements": [
                    item.model_dump(mode="json")
                    for item in criterion.evidence_requirements
                ],
                "levels": [
                    {
                        "level": item.level,
                        "label": item.label,
                        "descriptor": item.descriptor,
                    }
                    for item in criterion.levels
                ],
            },
            "learner_transcript": [
                item.model_dump(mode="json") for item in transcript
            ],
        }
        return LLMRequest(
            messages=[
                LLMMessage(
                    role=MessageRole.SYSTEM,
                    content=CRITERION_EVALUATION_SYSTEM_PROMPT,
                ),
                LLMMessage(
                    role=MessageRole.USER,
                    content=json.dumps(payload, ensure_ascii=False),
                ),
            ],
            temperature=0,
            max_input_tokens=4500,
            max_tokens=512,
            timeout_seconds=120,
            metadata={
                "session_id": session_id,
                "pipeline": "mini_cex_hidden_evaluation",
                "criterion_code": criterion.criterion_code,
            },
        )

    def _validate(
        self,
        *,
        criterion: AssessmentCriterion,
        output: SingleCriterionEvaluationOutput,
        transcript: Sequence[InteractionTranscriptItem],
    ) -> SingleCriterionEvaluationOutput:
        evidence = list(dict.fromkeys(output.evidence_sequence_numbers))
        learner_sequences = {
            item.sequence_number
            for item in transcript
            if item.source_type == InteractionActor.LEARNER
        }
        invalid_evidence = set(evidence) - learner_sequences
        if invalid_evidence:
            raise CriterionEvaluationError(
                "Evidence sequence does not belong to learner output: "
                f"{sorted(invalid_evidence)}"
            )

        if output.status == CriterionScoreStatus.NOT_ASSESSABLE:
            raise CriterionEvaluationError(
                "A text-assessable criterion cannot be NOT_ASSESSABLE"
            )
        if output.status == CriterionScoreStatus.ASSESSED:
            valid_levels = {item.level for item in criterion.levels}
            if output.level not in valid_levels:
                raise CriterionEvaluationError(
                    f"Invalid level {output.level}; allowed levels: "
                    f"{sorted(valid_levels)}"
                )
            if not output.comment or not output.comment.strip():
                raise CriterionEvaluationError("ASSESSED requires comment")
            if not evidence:
                raise CriterionEvaluationError(
                    "ASSESSED requires at least one learner evidence"
                )
        elif output.status == CriterionScoreStatus.NOT_OBSERVED:
            if output.level is not None:
                raise CriterionEvaluationError(
                    "NOT_OBSERVED must not include level"
                )
            if evidence:
                raise CriterionEvaluationError(
                    "NOT_OBSERVED must not include evidence"
                )

        return output.model_copy(update={"evidence_sequence_numbers": evidence})
