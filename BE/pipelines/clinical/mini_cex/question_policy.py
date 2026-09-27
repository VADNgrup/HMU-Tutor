from collections.abc import Mapping, Sequence
from models.clinical.assessment_rubric import AssessmentCriterion
from .contracts import (
    AssessorQuestionDecision, AssessorQuestionTarget, 
    CoverageStatus, CriterionEvidence, 
    MissingRequirement, ReasoningAnalysis,
)

def select_question_target(
    *,
    criteria: Sequence[AssessmentCriterion],
    analysis: ReasoningAnalysis,
    times_asked_by_criterion: Mapping[str, int],
    last_target_code: str | None = None,
    focus_areas: Sequence[str] = (),
    attempts_per_criterion: int = 2,
) -> AssessorQuestionDecision:
    # Số lượng câu hỏi tuyệt đối
    # = số lượng câu hỏi thường + 1
    # = (số tiêu chí đc phép hỏi x 2) + 1 (mỗi TC retry 1 lần + 1 lần bổ trợ nghiêm trọng)
    criterion_by_code = _validate_input(
        criteria, 
        times_asked_by_criterion, 
        last_target_code,
        attempts_per_criterion,
    )
    eligible = [item for item in criteria if 
                item.assessable_in_text         # Được đánh giá = text
                and item.question_addressable   # Được hỏi
                and not item.is_global]         # Ko phải ổng thể
    normal_limit = len(eligible) * attempts_per_criterion
    hard_limit = normal_limit + 1
    questions_asked = sum(times_asked_by_criterion.values())

    def result(should_ask, reason, target=None):
        return AssessorQuestionDecision(
            should_ask=should_ask, target=target, reason=reason,
            normal_limit=normal_limit, hard_limit=hard_limit,
            questions_asked=questions_asked,
        )

    if questions_asked >= hard_limit:
        return result(False, "absolute_question_limit_reached")

    evidence_by_code = {
        item.criterion_code: item for item in analysis.evidences
        if item.criterion_code in criterion_by_code
    }
    # Kiểm tra vấn đề nghiêm trọng trước
    critical = _valid_critical_target(
        analysis, criterion_by_code, evidence_by_code
    )
    if critical:
        criterion, evidence = critical
        asked = times_asked_by_criterion.get(criterion.criterion_code, 0)
        if asked < attempts_per_criterion + 1:
            gap = _select_gap(criterion, evidence)
            reason = "critical_issue_requires_clarification"
            return result(True, reason, _build_target(
                criterion, evidence, gap, reason, analysis.critical_issue
            ))

    if questions_asked >= normal_limit:
        return result(False, "normal_question_budget_reached")

    focus_set = set(focus_areas)
    candidates = [] # Xác định bằng cách bỏ 
    for criterion in eligible:
        evidence = evidence_by_code.get(
            criterion.criterion_code,
            CriterionEvidence(criterion_code=criterion.criterion_code),
        )
        asked = times_asked_by_criterion.get(criterion.criterion_code, 0)
        if evidence.coverage != CoverageStatus.SUFFICIENT and asked < attempts_per_criterion: #Tiêu chí đã đủ bằng chứng & Tiêu chí đã được hỏi hai lần.
            candidates.append((criterion, evidence, asked))
    if not candidates:
        return result(False, "no_questionable_evidence_gap")

    rank = {CoverageStatus.NONE: 0, CoverageStatus.PARTIAL: 1}
    # ưu tiên
    candidates.sort(key=lambda item: ( 
        not item[0].is_required,                        # Tiêu chí bắt buộc
        rank[item[1].coverage],                         # Bằng chứng >
        not bool(set(item[0].focus_areas) & focus_set), # Ndung trọng tâm của phiên
        item[2],                                        # Tiêu chí ít được hỏi hơn. ? 
        item[0].criterion_code == last_target_code,     # Tránh tiêu chí vừa được hỏi nếu có lựa chọn tương đương.
        -item[0].weight,                                # Trọng số >
        item[0].criterion_code,                         # Mã (stable)
    ))
    criterion, evidence, _ = candidates[0]
    gap = _select_gap(criterion, evidence)
    reason = _normal_reason(evidence, gap)
    return result(True, reason, _build_target(criterion, evidence, gap, reason))

def _validate_input(criteria, counts, last_code, attempts):
    if attempts < 1:
        raise ValueError("attempts_per_criterion must be greater than zero")
    
    by_code = {item.criterion_code: item for item in criteria}
    if len(by_code) != len(criteria):
        raise ValueError("criterion codes must be unique")
    
    if last_code is not None and last_code not in by_code:
        raise ValueError("last_target_code must exist in the rubric")
    
    if any(value < 0 for value in counts.values()):
        raise ValueError("question counts cannot be negative")
    
    if set(counts) - set(by_code):
        raise ValueError("question history contains an unknown criterion code")
    
    for criterion in criteria:
        codes = [item.requirement_code for item in criterion.evidence_requirements]
        if len(codes) != len(set(codes)):
            raise ValueError(f"requirement codes must be unique in {criterion.criterion_code}")
        
    return by_code

def _valid_critical_target(analysis, criterion_by_code, evidence_by_code):
    if not analysis.critical_issue_detected or not analysis.critical_issue: 
        return None
    
    code = analysis.critical_criterion_code
    if not code or code not in criterion_by_code: 
        return None
    
    criterion = criterion_by_code[code]
    evidence = evidence_by_code.get(code, CriterionEvidence(criterion_code=code))
    if (criterion.is_global or not criterion.assessable_in_text
            or not criterion.question_addressable
            or evidence.coverage == CoverageStatus.SUFFICIENT):
        return None
    
    return criterion, evidence

def _select_gap(criterion, evidence):
    configured = {item.requirement_code: item for item in criterion.evidence_requirements}
    gaps = [item for item in evidence.missing_requirements if item.requirement_code in configured] 

    gaps.sort(key=lambda item: (not configured[item.requirement_code].required, item.requirement_code)) # ưu tiên bắt buộc
    if not gaps:
        return None
    selected = configured[gaps[0].requirement_code]
    return MissingRequirement(
        requirement_code=selected.requirement_code,
        description=selected.description,
        required=selected.required,
    )

def _normal_reason(evidence, gap):
    if gap:
        return "required_requirement_missing" if gap.required else "optional_requirement_missing"   # có required cụ thể
    return ("criterion_evidence_missing" if evidence.coverage == CoverageStatus.NONE                # ko required cụ thể NONE|PARITAL
            else "criterion_evidence_partial")

def _build_target(criterion, evidence, gap, reason, critical_issue=None):
    return AssessorQuestionTarget(
        criterion_code=criterion.criterion_code,
        criterion_name=criterion.name,
        requirement_code=gap.requirement_code if gap else None,
        gap_description=critical_issue or (gap.description if gap else criterion.description),
        evidence_summary=evidence.evidence_summary,
        reason=reason,
        critical_issue=critical_issue,
    )
