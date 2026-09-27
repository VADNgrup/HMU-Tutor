from dataclasses import dataclass, field
from beanie import PydanticObjectId
from models.clinical.assessment_result import CriterionScore
from models.clinical.assessment_rubric import AssessmentCriterion
from models.clinical.enums import CriterionScoreStatus
from services.clinical.errors import AssessmentValidationError


@dataclass(frozen=True)
class CriterionEvaluationDraft:
    criterion_code: str
    status: CriterionScoreStatus
    level: int | None = None
    comment: str | None = None
    evidence_sequence_numbers: list[int] = field(
        default_factory=list
    )

@dataclass(frozen=True)
class ScoringResult:
    criterion_scores: list[CriterionScore]
    final_score: float | None

def score_assessment(
    *,
    criteria: list[AssessmentCriterion],
    evaluations: list[CriterionEvaluationDraft],
    interaction_ids_by_sequence: dict[int, PydanticObjectId],
) -> ScoringResult:
    criteria_by_code = {
        criterion.criterion_code: criterion
        for criterion in criteria
    }
    evaluations_by_code = {
        evaluation.criterion_code: evaluation
        for evaluation in evaluations
    }

    if len(criteria_by_code) != len(criteria):
        raise AssessmentValidationError("Rubric contains duplicate criterion codes")

    if len(evaluations_by_code) != len(evaluations):
        raise AssessmentValidationError("Evaluation contains duplicate criterion codes")

    unknown_codes = set(evaluations_by_code) - set(criteria_by_code)
    if unknown_codes:
        raise AssessmentValidationError(f"Unknown criterion codes: {sorted(unknown_codes)}")

    missing_codes = set(criteria_by_code) - set(evaluations_by_code)
    if missing_codes:
        raise AssessmentValidationError(f"Missing criterion evaluations: {sorted(missing_codes)}")

    criterion_scores: list[CriterionScore] = []
    weighted_sum = 0.0
    assessed_weight = 0.0

    for criterion in criteria:
        if criterion.weight < 0:
            raise AssessmentValidationError(
                f"Criterion {criterion.criterion_code} has a negative weight"
            )

        evaluation = evaluations_by_code[criterion.criterion_code]
        level = evaluation.level
        score: float | None = None

        if (
            not criterion.assessable_in_text
            and evaluation.status != CriterionScoreStatus.NOT_ASSESSABLE
        ):
            raise AssessmentValidationError(
                f"Criterion {criterion.criterion_code} must be NOT_ASSESSABLE"
            )
        if (
            criterion.assessable_in_text
            and evaluation.status == CriterionScoreStatus.NOT_ASSESSABLE
        ):
            raise AssessmentValidationError(
                f"Criterion {criterion.criterion_code} cannot be NOT_ASSESSABLE"
            )

        if evaluation.status == CriterionScoreStatus.ASSESSED:
            if level is None:
                raise AssessmentValidationError(
                    f"Criterion {criterion.criterion_code} "
                    "requires a level"
                )
            level_definition = next(
                (
                    item
                    for item in criterion.levels
                    if item.level == level
                ),
                None,
            )
            if level_definition is None:
                raise AssessmentValidationError(
                    f"Invalid level {level} for criterion "
                    f"{criterion.criterion_code}"
                )
            score = level_definition.score_value
        elif level is not None:
            raise AssessmentValidationError(
                f"Unassessed criterion {criterion.criterion_code} "
                "must not include a level"
            )

        interaction_ids: list[PydanticObjectId] = []

        for sequence_number in dict.fromkeys(
            evaluation.evidence_sequence_numbers
        ):
            interaction_id = interaction_ids_by_sequence.get(
                sequence_number
            )
            if interaction_id is None:
                raise AssessmentValidationError(f"Unknown evidence sequence: {sequence_number}")
            interaction_ids.append(interaction_id)

        criterion_scores.append(
            CriterionScore(
                criterion_code=criterion.criterion_code,
                criterion_name=criterion.name,
                weight=criterion.weight,
                status=evaluation.status,
                level=level,
                score=score,
                comment=evaluation.comment,
                interaction_ids=interaction_ids,
            )
        )

        if (
            evaluation.status == CriterionScoreStatus.ASSESSED
            and not criterion.is_global
            and score is not None
        ):
            weighted_sum += score * criterion.weight
            assessed_weight += criterion.weight

    final_score = None

    if assessed_weight > 0:
        final_score = round(weighted_sum / assessed_weight, 2)

    return ScoringResult(
        criterion_scores=criterion_scores,
        final_score=final_score,
    )
