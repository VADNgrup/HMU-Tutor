from models.training.knowledge_topic import TopicCompetencyKey
from dataclasses import dataclass
from math import isfinite

from beanie import PydanticObjectId
from models.clinical.assessment_result import ClinicalAssessmentResult
from models.clinical.enums import CompetencyAssessmentStatus, ResultStatus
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
        source_type = result.assessment_type.value.lower()
        return EvidenceBatch(result.id, result.version, [LearningEvidence(
            evidence_code=f"{source_type}:{config_ref.config_id}:{item.code}",
            assessed_at=result.created_at, assessment_id=result.id, source_type=source_type, source_version=result.version,
            irt=item.irt, competency_codes=[] if item.topic_code else [item.competency_code],
            topic_competencies=[TopicCompetencyKey(topic_code=item.topic_code, competency_code=item.competency_code)] if item.topic_code else [],
            result={"case_version": config_ref.version, "question_code": item.question_code,
                    "observation_code": item.observation_code, "level": item.level, "comment": item.comment,
                    "interaction_ids": [str(i) for i in item.interaction_ids]},
        ) for item in result.competency_scores if item.status == CompetencyAssessmentStatus.ASSESSED
            and item.level is not None and item.interaction_ids])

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
                topic_competencies=item.topic_competencies, result=result,
            ))
        return EvidenceBatch(session.id, session.version, evidence)
