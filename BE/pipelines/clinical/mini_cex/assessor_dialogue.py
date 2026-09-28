import json
import logging
from collections.abc import Sequence
from core.context import UnifiedContext
from core.stream_bus import StreamBus
from models import AssessmentCriterion, InteractionActor, InteractionType
from pipelines import BasePipeline, PipelineResult, PipelineState, run_step, stream_llm_text
from services.llm.client import LLMClient
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .contracts import (
    AssessorCaseView, CoverageStatus, CriterionEvidence,
    InteractionTranscriptItem, MissingRequirement, ReasoningAnalysis,
)
from .prompts.vi.assessor_dialogue import ASSESSOR_ANALYSIS_PROMPT, ASSESSOR_COMPLETE_MESSAGE, ASSESSOR_QUESTION_PROMPT
from .question_policy import select_question_target

logger = logging.getLogger(__name__)

class AssessorDialoguePipeline(BasePipeline):
    name = "mini_cex_assessor_dialogue"

    def __init__(
        self,
        llm: LLMClient,
        assessor_case: AssessorCaseView,
        criteria: Sequence[AssessmentCriterion],
        transcript: Sequence[InteractionTranscriptItem],
        *,
        focus_areas: Sequence[str] = (),
    ) -> None:
        self._llm = llm
        self._case = assessor_case
        self._criteria = tuple(criteria)
        self._transcript = tuple(transcript)
        self._focus_areas = tuple(focus_areas)

    async def run(self, context: UnifiedContext, stream: StreamBus) -> PipelineResult:
        state = PipelineState()

        analysis_result = await run_step(
            name="analyze_reasoning_evidence",
            stream=stream,
            state=state,
            source=self.name,
            operation=lambda: self._llm.generate_structured(
                self._analysis_request(),
                ReasoningAnalysis,
            ),
        )
        analysis = self._sanitize_analysis(analysis_result.value)

        async def decide_question():
            return select_question_target(
                criteria=self._criteria,
                analysis=analysis,
                times_asked_by_criterion=self._question_history()[0],
                last_target_code=self._question_history()[1],
                focus_areas=self._focus_areas,
            )

        decision = await run_step(
            name="select_question_target",
            stream=stream,
            state=state,
            source=self.name,
            operation=decide_question,
        )

        if decision.should_ask and decision.target:
            response = await run_step(
                name="generate_assessor_question",
                stream=stream,
                state=state,
                source=self.name,
                operation=lambda: stream_llm_text(
                    llm=self._llm,
                    request=self._question_request(context, decision.target.model_dump_json(exclude_none=True)),
                    stream=stream,
                    source=self.name,
                    step="generate_assessor_question",
                ),
            )
            content = response.content.strip()
            if not content:
                raise RuntimeError("Assessor returned an empty question")
            model_metadata = {
                "model": response.model,
                "usage": response.usage.model_dump(),
                "finish_reason": response.finish_reason,
            }
        else:
            content = ASSESSOR_COMPLETE_MESSAGE
            await stream.content(
                content,
                source=self.name,
                step="complete_assessor_dialogue",
            )
            model_metadata = {}

        return PipelineResult(
            pipeline_name=self.name,
            public_output={
                "actor": InteractionActor.AI_ASSESSOR.value,
                "interaction_type": InteractionType.MESSAGE.value,
                "content": content,
                "criterion_codes": (
                    [decision.target.criterion_code] if decision.target else []
                ),
                "can_finish_reasoning": not decision.should_ask,
            },
            private_output={
                "analysis": analysis.model_dump(mode="json"),
                "question_decision": decision.model_dump(mode="json"),
                "structured_attempts": analysis_result.attempts,
                "structured_repaired": analysis_result.repaired,
                **model_metadata,
            },
            steps=state.steps,
        )

    def _analysis_request(self) -> LLMRequest:
        rubric_data = [
            {
                "criterion_code": item.criterion_code,
                "name": item.name,
                "description": item.description,
                "is_required": item.is_required,
                "assessable_in_text": item.assessable_in_text,
                "question_addressable": item.question_addressable,
                "focus_areas": item.focus_areas,
                "evidence_requirements": [
                    requirement.model_dump(mode="json")
                    for requirement in item.evidence_requirements
                ],
            }
            for item in self._criteria
        ]
        return LLMRequest(
            messages=[
                LLMMessage(
                    role=MessageRole.SYSTEM,
                    content=ASSESSOR_ANALYSIS_PROMPT.format(
                        case_data=self._case.model_dump_json(exclude_none=True),
                        rubric_data=json.dumps(rubric_data, ensure_ascii=False),
                        transcript_data=json.dumps(
                            [item.model_dump(mode="json") for item in self._transcript],
                            ensure_ascii=False,
                        ),
                    ),
                )
            ],
            temperature=0,
            max_input_tokens=5000,
            max_tokens=768,
            timeout_seconds=120,
        )

    def _question_request(self, context: UnifiedContext, target_data: str) -> LLMRequest:
        history = [
            message if isinstance(message, LLMMessage) else LLMMessage.model_validate(message)
            for message in context.conversation_history
        ]
        return LLMRequest(
            messages=[
                LLMMessage(
                    role=MessageRole.SYSTEM,
                    content=ASSESSOR_QUESTION_PROMPT.format(
                        target_data=target_data,
                        last_question=self._last_assessor_question() or "Không có",
                    ),
                ),
                *history,
            ],
            temperature=0.2,
            max_input_tokens=1800,
            max_tokens=192,
            timeout_seconds=45,
        )

    def _sanitize_analysis(self, analysis: ReasoningAnalysis) -> ReasoningAnalysis:
        valid_codes = {item.criterion_code for item in self._criteria}
        valid_sequences = {
            item.sequence_number
            for item in self._transcript
            if item.source_type == InteractionActor.LEARNER
        }
        criteria_by_code = {item.criterion_code: item for item in self._criteria}
        evidences_by_code = {}
        for evidence in analysis.evidences:
            if evidence.criterion_code not in valid_codes:
                logger.warning(
                    "Ignoring unknown criterion code from reasoning analysis: %s",
                    evidence.criterion_code,
                )
                continue
            criterion = criteria_by_code[evidence.criterion_code]
            valid_requirements = {
                item.requirement_code: item for item in criterion.evidence_requirements
            }
            sequences = [
                number for number in dict.fromkeys(evidence.sequence_numbers)
                if number in valid_sequences
            ]
            missing = []
            seen_requirements = set()
            for item in evidence.missing_requirements:
                configured = valid_requirements.get(item.requirement_code)
                if configured is None:
                    logger.warning(
                        "Ignoring unknown requirement code %s for criterion %s",
                        item.requirement_code,
                        evidence.criterion_code,
                    )
                    continue
                if item.requirement_code in seen_requirements:
                    continue
                seen_requirements.add(item.requirement_code)
                missing.append(MissingRequirement(
                    requirement_code=configured.requirement_code,
                    description=configured.description,
                    required=configured.required,
                ))
            coverage = evidence.coverage
            if not sequences and coverage == CoverageStatus.SUFFICIENT:
                coverage = CoverageStatus.NONE
            evidences_by_code[evidence.criterion_code] = evidence.model_copy(update={
                "sequence_numbers": sequences,
                "coverage": coverage,
                "missing_requirements": missing,
            })
        for criterion in self._criteria:
            if criterion.criterion_code not in evidences_by_code:
                evidences_by_code[criterion.criterion_code] = CriterionEvidence(
                    criterion_code=criterion.criterion_code,
                    missing_requirements=[MissingRequirement(
                        requirement_code=item.requirement_code,
                        description=item.description,
                        required=item.required,
                    ) for item in criterion.evidence_requirements],
                )
        critical_code = analysis.critical_criterion_code
        if critical_code not in valid_codes:
            if critical_code is not None:
                logger.warning(
                    "Ignoring unknown critical criterion code: %s", critical_code
                )
            critical_code = None
        return analysis.model_copy(
            update={
                "evidences": list(evidences_by_code.values()),
                "critical_criterion_code": critical_code,
            }
        )

    def _question_history(self) -> tuple[dict[str, int], str | None]:
        counts: dict[str, int] = {}
        last_code = None
        valid_codes = {item.criterion_code for item in self._criteria}
        for item in self._transcript:
            if (item.source_type != InteractionActor.AI_ASSESSOR
                    or item.phase.value != "CASE_PRESENTATION"):
                continue
            for code in item.criterion_codes:
                if code not in valid_codes:
                    continue
                counts[code] = counts.get(code, 0) + 1
                last_code = code
        return counts, last_code

    def _last_assessor_question(self) -> str | None:
        return next((
            item.content for item in reversed(self._transcript)
            if item.source_type == InteractionActor.AI_ASSESSOR
        ), None)
