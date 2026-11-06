from pipelines.clinical.evaluation.contracts import EvaluationInput
from pipelines.clinical.evaluation.system_evaluation import SystemEvaluationPipeline
from services.llm.client import LLMClient
from .evaluation_context import require_policy, prepare_criterion
from .criterion_evaluator import CriterionEvaluator


class MiniCEXEvaluationPipeline(SystemEvaluationPipeline):
    name = "mini_cex_evaluation"

    def __init__(self, llm: LLMClient, snapshot: EvaluationInput) -> None:
        for criterion in snapshot.criteria:
            require_policy(criterion.criterion_code)
        evaluator = CriterionEvaluator(llm, session_id=snapshot.session_id)
        super().__init__(snapshot, prepare=prepare_criterion, evaluate=evaluator.evaluate)
