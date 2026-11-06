from math import isfinite
from models.clinical.assessment_result import ClinicalAssessmentResult
from models.clinical.enums import CriterionScoreStatus, ResultStatus
from models.theory_test.question import QuestionType
from models.theory_test.session import SessionStatus, TheoryTestSession
from models.tutor.learning_profile import CompetencyEvidence, LearningEvidence


class EvidenceExtractor:
    def clinical(self, result: ClinicalAssessmentResult) -> LearningEvidence:
        if result.status not in (ResultStatus.AWAITING_REVIEW, ResultStatus.FINALIZED):
            raise ValueError("Clinical evidence requires a submitted assessment")
        occurred_at = (result.learner_reflection.submitted_at if result.learner_reflection else None)
        occurred_at = occurred_at or result.created_at
        observations = []
        scores = result.observation_scores if result.case_minicex_config_ref else result.criterion_scores
        for criterion in scores:
            if (criterion.status != CriterionScoreStatus.ASSESSED or criterion.is_global
                    or not criterion.interaction_ids or criterion.score is None
                    or criterion.max_score is None or not isfinite(criterion.max_score)
                    or criterion.max_score <= 0 or not isfinite(criterion.score)
                    or not 0 <= criterion.score <= criterion.max_score
                    or not isfinite(criterion.weight) or criterion.weight <= 0):
                continue
            for ref in criterion.competency_refs:
                observations.append(CompetencyEvidence(
                    **ref.model_dump(), topic_codes=criterion.topic_codes,
                    criterion_code=criterion.criterion_code, interaction_ids=criterion.interaction_ids,
                    observation_code=getattr(criterion, "observation_code", None),
                    score=criterion.score / criterion.max_score, weight=criterion.weight,
                ))
        return LearningEvidence(
            src_id=result.id, src_type="clinical_assessment", occurred_at=occurred_at,
            medical_record_id=result.medical_record_id, rubric_id=result.rubric_id,
            topic_codes=result.topic_codes, observations=observations,
        )

    def theory(self, session: TheoryTestSession) -> LearningEvidence:
        if session.status != SessionStatus.SUBMITTED or session.submitted_at is None:
            raise ValueError("Theory evidence requires a submitted test")
        observations = []
        question_ids = []
        for item in session.items:
            if (item.question_snapshot.type != QuestionType.MCQ
                    or not isfinite(item.max_score) or item.max_score <= 0):
                continue
            score = float(item.user_answer.mcq_selected == item.question_snapshot.mcq_content.correct_key)
            question_ids.append(item.question_id)
            for ref in item.competency_refs:
                observations.append(CompetencyEvidence(
                    **ref.model_dump(), topic_codes=sorted(set(item.topic_codes)),
                    question_id=item.question_id, question_version=item.question_version,
                    answered=item.user_answer.mcq_selected is not None,
                    score=score, weight=item.max_score,
                ))
        return LearningEvidence(
            src_id=session.id, src_type="theory_test", occurred_at=session.submitted_at,
            topic_codes=sorted({code for item in session.items for code in item.topic_codes}),
            observations=observations, question_ids=question_ids,
        )
