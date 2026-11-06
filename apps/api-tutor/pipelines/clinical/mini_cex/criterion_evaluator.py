import json
import logging
import time
from pipelines.clinical.evaluation.contracts import CriterionInput, CriterionDecision
from pipelines.clinical.evaluation.system_evaluation import DecisionValidator
from services.llm.client import LLMClient
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .evaluation_context import MAX_ATTEMPTS, MAX_INPUT_TOKENS, MAX_OUTPUT_TOKENS, TIMEOUT_SECONDS
from .prompts.vi.criterion_evaluation import CRITERION_EVALUATION_SYSTEM_PROMPT

logger = logging.getLogger(__name__)

class CriterionEvaluator:
    def __init__(self, llm: LLMClient, *, session_id: str) -> None:
        self._llm = llm
        self._session_id = session_id

    async def evaluate(self, packet: CriterionInput, validator: DecisionValidator) -> CriterionDecision:
        started = time.perf_counter()
        generated = await self._llm.generate_structured(
            self._build_request(packet), CriterionDecision,
            validator=validator, max_attempts=MAX_ATTEMPTS,
        )
        logger.info(
            "Mini-CEX session=%s criterion=%s seconds=%.2f attempts=%s prompt_tokens=%s completion_tokens=%s",
            self._session_id, packet.criterion.criterion_code, time.perf_counter() - started,
            generated.attempts, generated.usage.prompt_tokens, generated.usage.completion_tokens,
        )
        return generated.value

    def _build_request(self, packet: CriterionInput) -> LLMRequest:
        criterion = packet.criterion
        payload = {
            "criterion": {
                "name": criterion.name, "description": criterion.description,
                "evidence_requirements": [item.model_dump(mode="json") for item in criterion.evidence_requirements],
                "levels": [item.model_dump(exclude={"score_value"}) for item in criterion.levels],
            },
            "reference_data": packet.reference_data,
            "rule_findings": packet.rule_findings,
            "evidence": [
                {"id": item.evidence_id, "actor": item.source_type, "content": item.content,
                 "phase": item.metadata.get("phase"), "type": item.metadata.get("interaction_type")}
                for item in packet.evidence
            ],
            "allowed_evidence_ids": [item.evidence_id for item in packet.evidence if item.citable],
        }
        return LLMRequest(
            messages=[
                LLMMessage(role=MessageRole.SYSTEM, content=CRITERION_EVALUATION_SYSTEM_PROMPT),
                LLMMessage(role=MessageRole.USER, content=json.dumps(payload, ensure_ascii=False, separators=(",", ":"))),
            ],
            temperature=0, max_input_tokens=MAX_INPUT_TOKENS,
            max_tokens=MAX_OUTPUT_TOKENS, timeout_seconds=TIMEOUT_SECONDS,
            metadata={"session_id": self._session_id, "criterion_code": criterion.criterion_code, "pipeline": "mini_cex_evaluation"},
        )
