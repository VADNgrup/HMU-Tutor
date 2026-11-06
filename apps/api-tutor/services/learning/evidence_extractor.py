from math import isfinite
from models.clinical.assessment_result import ClinicalAssessmentResult
from models.clinical.enums import CriterionLevelStatus, ResultStatus
from models.theory_test.question import QuestionType
from models.theory_test.session import SessionStatus, TheoryTestSession
from models.tutor.learning_profile import CompetencyEvidence, LearningEvidence


class EvidenceExtractor:
    def clinical(self, result: ClinicalAssessmentResult) -> LearningEvidence:
        if result.status not in (ResultStatus.AWAITING_REVIEW, ResultStatus.FINALIZED):
            raise ValueError("Clinical evidence requires a submitted assessment")
        occurred_at = result.finalized_at or result.created_at
        observations = []
        parents = {item.criterion_code: item for item in result.criterion_levels}
        reviewed_codes = {item.criterion_code for item in result.revisions}
        scores = result.observation_scores or result.criterion_levels
        for item in scores:
            reviewed = item.criterion_code in reviewed_codes
            effective = parents[item.criterion_code] if reviewed else item
            if (effective.status != CriterionLevelStatus.ASSESSED or effective.level is None
                    or item.is_global or item.weight <= 0 or (not effective.interaction_ids and not reviewed)):
                continue
            for ref in item.competency_refs:
                observations.append(CompetencyEvidence(
                    **ref.model_dump(), topic_codes=item.topic_codes, criterion_code=item.criterion_code,
                    observation_code=getattr(item, "observation_code", None),
                    interaction_ids=effective.interaction_ids, level=effective.level,
                    reviewed=reviewed, weight=item.weight,
                ))
        # A teacher can assess a previously unobserved criterion.
        covered = {item.criterion_code for item in observations}
        for code in reviewed_codes - covered:
            item = parents[code]
            if item.is_global or item.weight <= 0:
                continue
            for ref in item.competency_refs:
                observations.append(CompetencyEvidence(
                    **ref.model_dump(), topic_codes=item.topic_codes, criterion_code=code,
                    interaction_ids=item.interaction_ids, level=item.level, reviewed=True, weight=item.weight,
                ))
        return LearningEvidence(
            src_id=result.id, src_type="clinical_assessment", source_version=result.version, occurred_at=occurred_at,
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
