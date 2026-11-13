from models.clinical.case_minicex_config import CaseMiniCEXCriterion
from models.clinical.case_cbd_config import CaseCBDCriterion
from math import isfinite
from dataclasses import dataclass, field
from beanie import PydanticObjectId
from models import CriterionLevel, CriterionLevelStatus, InteractionActor
from services.clinical.errors import AssessmentValidationError
from pipelines.clinical.evaluation.contracts import EvaluationInput, EvaluationOutput
from models.clinical.assessment_result import CaseObservationScore

@dataclass(frozen=True)
class CriterionEvaluationDraft:
    criterion_code: str
    status: CriterionLevelStatus
    level: int | None = None
    comment: str | None = None
    evidence_sequence_numbers: list[int] = field(
        default_factory=list
    )

@dataclass(frozen=True)
class EvaluationResult:
    criterion_levels: list[CriterionLevel]
    observation_scores: list[CaseObservationScore] = field(default_factory=list)

def validate_evaluation(*, snapshot: EvaluationInput, evaluations: list[dict], interactions):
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
                raise ValueError("Evaluation requires learner evidence from the snapshot")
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
    evaluation = validate_assessment(
        criteria=snapshot.criteria, evaluations=drafts, interaction_ids_by_sequence=ids_by_sequence,
    )
    if snapshot.reference_data.get("case_observations"):
        return aggregate_levels(snapshot, evaluation)
    return evaluation


def nearest_level(value: float, levels) -> int:
    # Resolve ties toward the lower level.
    return min(levels, key=lambda item: (abs(item.level - value), item.level)).level


def aggregate_levels(snapshot: EvaluationInput, evaluation: EvaluationResult) -> EvaluationResult:
    definitions = snapshot.reference_data["case_observations"]
    parents = [CaseMiniCEXCriterion.model_validate(item) for item in snapshot.reference_data["case_criteria"]]
    criteria, observations = [], []
    for parent in parents:
        children = [item for item in evaluation.criterion_levels
                    if definitions.get(item.criterion_code, {}).get("criterion_code", item.criterion_code) == parent.criterion_code]
        if not any(item.criterion_code in definitions for item in children):
            criteria.extend(children)
            continue
        assessed = [item for item in children if item.status == CriterionLevelStatus.ASSESSED and item.level is not None]
        weight = sum(item.weight for item in assessed)
        level = nearest_level(sum(item.level * item.weight for item in assessed) / weight, parent.levels) if weight > 0 else None
        status = (CriterionLevelStatus.ASSESSED if level is not None else CriterionLevelStatus.NOT_ASSESSABLE
                  if children and all(item.status == CriterionLevelStatus.NOT_ASSESSABLE for item in children)
                  else CriterionLevelStatus.NOT_OBSERVED)
        criteria.append(CriterionLevel(
            irt=parent.irt,
            criterion_code=parent.criterion_code, criterion_name=parent.name,
            topic_codes=parent.topic_codes, competency_refs=parent.competency_refs, weight=parent.weight, is_global=parent.is_global,
            status=status, level=level,
            interaction_ids=list(dict.fromkeys(identifier for item in assessed for identifier in item.interaction_ids)),
            comment="; ".join(item.comment for item in children if item.comment) or None,
        ))
        observation_weight = weight or sum(item.weight for item in children)
        for item in children:
            observations.append(CaseObservationScore(**{
                **item.model_dump(), "observation_code": item.criterion_code,
                "criterion_code": parent.criterion_code, "topic_codes": parent.topic_codes, "irt": None,
                "weight": parent.weight * item.weight / observation_weight if observation_weight > 0 else 0,
            }))
    return EvaluationResult(criterion_levels=criteria, observation_scores=observations)


def validate_assessment(
    *,
    criteria: list[CaseMiniCEXCriterion | CaseCBDCriterion],
    evaluations: list[CriterionEvaluationDraft],
    interaction_ids_by_sequence: dict[int, PydanticObjectId],
) -> EvaluationResult:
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

    criterion_levels: list[CriterionLevel] = []

    for criterion in criteria:
        if not isfinite(criterion.weight) or criterion.weight < 0:
            raise AssessmentValidationError(
                f"Criterion {criterion.criterion_code} has an invalid weight"
            )

        evaluation = evaluations_by_code[criterion.criterion_code]
        level = evaluation.level

        if (
            not criterion.assessable_in_text
            and evaluation.status != CriterionLevelStatus.NOT_ASSESSABLE
        ):
            raise AssessmentValidationError(
                f"Criterion {criterion.criterion_code} must be NOT_ASSESSABLE"
            )
        if (
            criterion.assessable_in_text
            and evaluation.status == CriterionLevelStatus.NOT_ASSESSABLE
        ):
            raise AssessmentValidationError(
                f"Criterion {criterion.criterion_code} cannot be NOT_ASSESSABLE"
            )

        if evaluation.status == CriterionLevelStatus.ASSESSED:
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

        criterion_levels.append(
            CriterionLevel(
                irt=criterion.irt,
                topic_codes=criterion.topic_codes,
                criterion_code=criterion.criterion_code,
                criterion_name=criterion.name,
                competency_refs=[ref.model_copy(deep=True) for ref in criterion.competency_refs],
                is_global=criterion.is_global,
                weight=criterion.weight,
                status=evaluation.status,
                level=level,
                comment=evaluation.comment,
                interaction_ids=interaction_ids,
            )
        )

    return EvaluationResult(criterion_levels=criterion_levels)
