from math import isfinite
from models.clinical.assessment_result import ClinicalAssessmentResult
from models.clinical.enums import CriterionScoreStatus, ResultStatus
from models.theory_test.question import QuestionType
from models.theory_test.session import SessionStatus, TheoryTestSession
from models.tutor.learning_profile import CompetencyEvidence, LearningEvidence, TopicEvidence

class EvidenceExtractor:
    def clinical(self, result: ClinicalAssessmentResult) -> LearningEvidence:
        if result.status not in (ResultStatus.AWAITING_REVIEW, ResultStatus.FINALIZED):
            raise ValueError("Clinical evidence requires a submitted assessment")
        occurred_at = (result.learner_reflection.submitted_at if result.learner_reflection else None)
        occurred_at = occurred_at or result.finalized_at or result.updated_at
        topics = [TopicEvidence(topic_code=code) for code in sorted(set(result.topic_codes))]
        competency_scores = {}

        for criterion in result.criterion_scores:
            if (criterion.status != CriterionScoreStatus.ASSESSED or criterion.is_global
                    or not criterion.interaction_ids or criterion.score is None
                    or criterion.max_score is None or not isfinite(criterion.max_score)
                    or criterion.max_score <= 0 or not isfinite(criterion.score)
                    or not 0 <= criterion.score <= criterion.max_score
                    or not isfinite(criterion.weight) or criterion.weight <= 0):
                continue
            for ref in criterion.competency_refs:
                key = (ref.framework_id, ref.framework_version, ref.competency_code)
                competency_scores.setdefault(key, []).append(criterion)

        competencies = [CompetencyEvidence(
            framework_id=key[0], framework_version=key[1], competency_code=key[2],
            criterion_codes=sorted({item.criterion_code for item in criteria}),
            score=sum(item.score / item.max_score * item.weight for item in criteria) / sum(item.weight for item in criteria),
        ) for key, criteria in sorted(competency_scores.items(), key=lambda item: tuple(map(str, item[0])))]

        return LearningEvidence(src_id=result.id, src_type="clinical_assessment", occurred_at=occurred_at, topics=topics, competencies=competencies)

    def theory(self, session: TheoryTestSession) -> LearningEvidence:
        if session.status != SessionStatus.SUBMITTED or session.submitted_at is None:
            raise ValueError("Theory evidence requires a submitted test")
        grouped_topics = {}
        grouped_competencies = {}
        for item in session.items:
            for code in item.topic_codes:
                grouped_topics.setdefault(code, [])
            if (item.question_snapshot.type != QuestionType.MCQ
                    or not isfinite(item.max_score) or item.max_score <= 0):
                continue
            earned = (item.max_score if item.user_answer.mcq_selected ==
                      item.question_snapshot.mcq_content.correct_key else 0)
            for code in set(item.topic_codes):
                grouped_topics[code].append((item.question_id, earned, item.max_score))
            for ref in item.competency_refs:
                key = (ref.framework_id, ref.framework_version, ref.competency_code)
                grouped_competencies.setdefault(key, []).append((item.question_id, earned, item.max_score))

        topics = [TopicEvidence(
            topic_code=code,
            question_ids=list(dict.fromkeys(identifier for identifier, _, _ in values)),
            score=sum(score for _, score, _ in values) / sum(maximum for _, _, maximum in values)
            if values else None,
        ) for code, values in sorted(grouped_topics.items())]

        competencies = [CompetencyEvidence(
            framework_id=key[0], framework_version=key[1], competency_code=key[2],
            question_ids=list(dict.fromkeys(identifier for identifier, _, _ in values)),
            score=sum(score for _, score, _ in values) / sum(maximum for _, _, maximum in values),
        ) for key, values in sorted(grouped_competencies.items(), key=lambda item: tuple(map(str, item[0])))]
        return LearningEvidence(src_id=session.id, src_type="theory_test", occurred_at=session.submitted_at, topics=topics, competencies=competencies)
