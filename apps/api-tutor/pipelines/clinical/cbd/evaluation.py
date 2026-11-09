import json
from pipelines.clinical.evaluation.contracts import CriterionDecision
from pipelines.clinical.evaluation.system_evaluation import SystemEvaluationPipeline
from services.llm.types import LLMMessage, LLMRequest, MessageRole
from .evaluation_context import prepare_criterion
from .prompts.vi.criterion_evaluation import CRITERION_EVALUATION_SYSTEM_PROMPT
from .prompts.vi.advance_evaluation import ADVANCE_EVALUATION_PROMPT


class CBDEvaluationPipeline(SystemEvaluationPipeline):
    name = "cbd_evaluation"

    def __init__(self, llm, snapshot):
        async def evaluate(packet, validator):
            if not packet.evidence:
                return CriterionDecision(status="NOT_OBSERVED", comment="Không có câu trả lời cho tiêu chí này.")
            request = LLMRequest(
                messages=[LLMMessage(role=MessageRole.SYSTEM, content=(ADVANCE_EVALUATION_PROMPT if snapshot.policy_version == "cbd-advance-v1" else CRITERION_EVALUATION_SYSTEM_PROMPT)),
                          LLMMessage(role=MessageRole.USER, content=json.dumps(packet.model_dump(mode="json"), ensure_ascii=False))],
                temperature=0, max_input_tokens=12000, max_tokens=512, timeout_seconds=360,
                metadata={"session_id": snapshot.session_id, "criterion_code": packet.criterion.criterion_code,
                          "pipeline": self.name},
            )
            generated = await llm.generate_structured(request, CriterionDecision, validator=validator, max_attempts=1)
            return generated.value
        super().__init__(snapshot, prepare=prepare_criterion, evaluate=evaluate)
