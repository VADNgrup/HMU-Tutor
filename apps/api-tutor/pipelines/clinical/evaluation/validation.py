from .contracts import EvaluationInput, CriterionDecision, CriterionInput
from models.clinical.enums import CriterionScoreStatus

def validate_criterion_input(snapshot: EvaluationInput, packet: CriterionInput) -> None:
    originals = {item.evidence_id: item for item in snapshot.evidence}
    ids = [item.evidence_id for item in packet.evidence]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate evidence in criterion input")
    for item in packet.evidence:
        # Adapter chỉ chọn evidence, không sửa nội dung/nguồn hoặc nâng quyền trích dẫn.
        if originals.get(item.evidence_id) != item:
            raise ValueError(f"Evidence differs from snapshot: {item.evidence_id}")
    if not packet.assessable:
        if not packet.limitation or not packet.limitation.strip():
            raise ValueError("Non-assessable criterion requires a limitation")
    elif not packet.criterion.levels:
        raise ValueError("Assessable criterion requires levels")

def validate_decision(packet: CriterionInput, decision: CriterionDecision) -> CriterionDecision:
    decision = CriterionDecision.model_validate(decision.model_dump())
    if packet.assessable and decision.status == CriterionScoreStatus.NOT_ASSESSABLE:
        raise ValueError("Evaluator cannot decide NOT_ASSESSABLE")
    if not packet.assessable and decision.status != CriterionScoreStatus.NOT_ASSESSABLE:
        raise ValueError("Non-assessable criterion must be NOT_ASSESSABLE")
    if decision.status == CriterionScoreStatus.ASSESSED:
        if decision.level not in {item.level for item in packet.criterion.levels}:
            raise ValueError(f"Invalid level: {decision.level}")
    allowed = {item.evidence_id for item in packet.evidence if item.citable}
    if set(decision.evidence_ids) - allowed:
        raise ValueError("Evidence is not citable or not in criterion input")
    return decision.model_copy(update={"evidence_ids": list(dict.fromkeys(decision.evidence_ids))})
