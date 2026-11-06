from dataclasses import dataclass, field
from beanie import PydanticObjectId
from models import CriterionScore, AssessmentCriterion, CriterionScoreStatus, InteractionActor
from services.clinical.errors import AssessmentValidationError
from pipelines.clinical.evaluation.contracts import EvaluationInput, EvaluationOutput
from models.clinical.assessment_result import CaseObservationScore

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
    observation_scores: list[CaseObservationScore] = field(default_factory=list)

def score_evaluation(*, snapshot: EvaluationInput, evaluations: list[dict], interactions):
    output = EvaluationOutput.model_validate({"evaluations": evaluations})
    evidence = {item.evidence_id: item for item in snapshot.evidence}
    originals = {str(item.id): item for item in interactions}
    ids_by_sequence = {}
    drafts = []
    for result in output.evaluations:
        sequences = []
        for evidence_id in result.evidence_ids:
            item = evidence.get(evidence_id)
            if item is None or not item.citable or item.source_type != InteractionActor.LEARNER:
                raise ValueError("Scoring requires learner evidence from the snapshot")
            original = originals.get(item.source_id)
            if (
                original is None or str(original.session_id) != snapshot.session_id
                or item.metadata.get("session_id") != snapshot.session_id
                or original.source_type != InteractionActor.LEARNER
                or original.sequence_number != item.metadata.get("sequence_number")
                or original.content != item.content
            ):
                raise ValueError("Evidence does not match the loaded session interaction")
            sequences.append(original.sequence_number)
            ids_by_sequence[original.sequence_number] = PydanticObjectId(original.id)
        drafts.append(CriterionEvaluationDraft(
            criterion_code=result.criterion_code, status=result.status, level=result.level,
            comment=result.comment, evidence_sequence_numbers=sequences,
        ))
    scoring = score_assessment(
        criteria=snapshot.criteria, evaluations=drafts, interaction_ids_by_sequence=ids_by_sequence,
    )
    if snapshot.reference_data.get("case_observations"):
        return aggregate_case_scores(snapshot, scoring)
    return scoring


def aggregate_case_scores(snapshot: EvaluationInput, scoring: ScoringResult) -> ScoringResult:
    definitions = snapshot.reference_data["case_observations"]
    parents = [AssessmentCriterion.model_validate(item) for item in snapshot.reference_data["rubric_criteria"]]
    observation_scores = []
    criterion_scores = []
    for parent in parents:
        children = [item for item in scoring.criterion_scores
                    if definitions.get(item.criterion_code, {}).get("criterion_code", item.criterion_code) == parent.criterion_code]
        assessed = [item for item in children if item.status == CriterionScoreStatus.ASSESSED
                    and item.score is not None and item.max_score and item.max_score > 0]
        denominator = sum(item.weight for item in assessed)
        parent_max = max((level.score_value for level in parent.levels), default=0)
        score = (sum(item.score / item.max_score * item.weight for item in assessed) / denominator * parent_max
                 if denominator > 0 else None)
        status = (CriterionScoreStatus.ASSESSED if score is not None else CriterionScoreStatus.NOT_ASSESSABLE
                  if children and all(item.status == CriterionScoreStatus.NOT_ASSESSABLE for item in children)
                  else CriterionScoreStatus.NOT_OBSERVED)
        criterion_scores.append(CriterionScore(
            criterion_code=parent.criterion_code, criterion_name=parent.name, competency_refs=parent.competency_refs,
            max_score=parent_max, is_global=parent.is_global, weight=parent.weight, score=score, status=status,
            level=children[0].level if len(children) == 1 and children[0].criterion_code == parent.criterion_code else None,
            interaction_ids=list(dict.fromkeys(identifier for item in assessed for identifier in item.interaction_ids)),
            comment="; ".join(f"{item.criterion_name}: {item.comment}" for item in children if item.comment) or None,
        ))
        for item in children:
            definition = definitions.get(item.criterion_code, {})
            observation_scores.append(CaseObservationScore(**{
                **item.model_dump(), "observation_code": item.criterion_code,
                "criterion_code": parent.criterion_code, "topic_codes": definition.get("topic_codes", []),
                "weight": parent.weight * item.weight / denominator if denominator > 0 else 0,
            }))
    included = [item for item in criterion_scores if item.status == CriterionScoreStatus.ASSESSED
                and not item.is_global and item.max_score and item.max_score > 0 and item.weight > 0]
    final = (round(sum(item.score / item.max_score * item.weight for item in included)
                   / sum(item.weight for item in included) * 10, 2) if included else None)
    return ScoringResult(criterion_scores=criterion_scores, final_score=final, observation_scores=observation_scores)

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
                competency_refs=[ref.model_copy(deep=True) for ref in criterion.competency_refs],
                max_score=max((item.score_value for item in criterion.levels), default=0),
                is_global=criterion.is_global,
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
        final_score=(
            round(final_score / 4 * 10, 2)
            if final_score is not None else None
        ),
    )
