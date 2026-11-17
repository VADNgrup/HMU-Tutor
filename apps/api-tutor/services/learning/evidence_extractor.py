from dataclasses import dataclass
from math import isfinite

from beanie import PydanticObjectId
from models.clinical.assessment_result import ClinicalAssessmentResult
from models.clinical.enums import CriterionLevelStatus, ResultStatus
from models.theory_test.question import QuestionType
from models.theory_test.adaptive_session import AdaptiveSession
from models.theory_test.session import GradingStatus, SessionStatus, TheoryTestSession
from models.tutor.learning_profile import LearningEvidence

@dataclass
class EvidenceBatch:
    assessment_id: PydanticObjectId
    source_version: int
    evidence: list[LearningEvidence]

class EvidenceExtractor:
    def clinical(self, result: ClinicalAssessmentResult) -> EvidenceBatch:
        if result.status not in (ResultStatus.AWAITING_REVIEW, ResultStatus.FINALIZED):
            raise ValueError("Clinical evidence requires a submitted assessment")
        config_ref = result.case_minicex_config_ref or result.case_cbd_config_ref
        if config_ref is None:
            raise ValueError("Clinical evidence requires a pinned case config")
        reviewed_codes = {item.criterion_code for item in result.revisions}
        evidence = []
        for item in result.criterion_levels:
            if (item.status != CriterionLevelStatus.ASSESSED or item.level is None
                    or item.is_global or item.weight <= 0
                    or (not item.interaction_ids and item.criterion_code not in reviewed_codes)):
                continue
            evidence.append(LearningEvidence(
                evidence_code=f"{result.assessment_type.value.lower()}:{config_ref.config_id}:{item.criterion_code}",
                assessed_at=result.created_at, assessment_id=result.id,
                source_type=result.assessment_type.value.lower(), source_version=result.version,
                irt=item.irt,
                competency_refs=item.competency_refs, topic_codes=sorted(set(item.topic_codes)),
                result={
                    "case_version": config_ref.version,
                    "rubric_id": str(result.rubric_id),
                    "rubric_version": result.rubric_version,
                    "level": item.level,
                    "weight": item.weight, 
                    "comment": item.comment,
                    "interaction_ids": [str(identifier) for identifier in item.interaction_ids]},
            ))
        return EvidenceBatch(result.id, result.version, evidence)

    def theory(self, session: TheoryTestSession | AdaptiveSession) -> EvidenceBatch:
        if session.status != SessionStatus.SUBMITTED or session.submitted_at is None:
            raise ValueError("Theory evidence requires a submitted test")
        if getattr(session, "test_id", None) is not None and session.grading_status != GradingStatus.GRADED:
            raise ValueError("Theory evidence requires completed grading")
        evidence = []
        for item in session.items:
            kind = item.question_snapshot.type
            if kind == QuestionType.MCQ:
                if not isfinite(item.max_score) or item.max_score <= 0:
                    continue
                result = {
                    "selected": item.user_answer.mcq_selected,
                    "correct": item.user_answer.mcq_selected == item.question_snapshot.mcq_content.correct_key,
                    "answered": item.user_answer.mcq_selected is not None,
                    "weight": item.max_score,
                }
            elif kind == QuestionType.SA:
                result = {
                    "answer": item.user_answer.sa_text, 
                    "level": item.level,
                    "similarity": item.similarity, 
                    "answered": bool((item.user_answer.sa_text or "").strip())
                }
            else:
                continue
            result["question_version"] = item.question_version
            evidence.append(LearningEvidence(
                evidence_code=f"question:{item.question_id}", assessed_at=session.submitted_at,
                assessment_id=session.id, source_type=kind.value.lower(), source_version=session.version,
                irt=item.irt,
                competency_refs=item.competency_refs, topic_codes=sorted(set(item.topic_codes)), result=result,
            ))
        return EvidenceBatch(session.id, session.version, evidence)
