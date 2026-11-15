from dataclasses import dataclass
from copy import deepcopy
from models import AssessmentPhase, AssessmentType, InteractionActor, InteractionType as T, AssessmentCriterion
from pipelines.clinical.evaluation.contracts import EvaluationEvidence, EvaluationInput, CriterionInput
from .context_builder import MiniCEXContextBuilder
from .clinical_lookup import build_lookup_facts

POLICY_VERSION = "mini-cex-v4-case-config"
MAX_INPUT_TOKENS = 5120
MAX_OUTPUT_TOKENS = 192
TIMEOUT_SECONDS = 360
MAX_ATTEMPTS = 1

@dataclass(frozen=True)
class CriterionPolicy:
    interaction_types: tuple[T, ...]
    reference_fields: tuple[str, ...]

POLICIES = {
    "MINICEX-HISTORY": CriterionPolicy((T.MESSAGE,), ("patient", "key_findings", "red_flags")),
    "MINICEX-EXAM": CriterionPolicy((T.PHYSICAL_EXAM, T.CASE_PRESENTATION, T.MESSAGE), ("vital_signs", "physical_examinations", "red_flags")),
    "MINICEX-REASONING": CriterionPolicy((T.CASE_PRESENTATION, T.REASONING_ANSWER, T.PHYSICAL_EXAM, T.CLINICAL_ACTION), ("diagnoses", "key_findings", "differential_diagnoses", "red_flags")),
    "MINICEX-MANAGEMENT": CriterionPolicy((T.CASE_PRESENTATION, T.REASONING_ANSWER, T.MESSAGE, T.CLINICAL_ACTION), ("patient", "vital_signs", "diagnoses", "management_principles", "red_flags")),
    "MINICEX-DECISION": CriterionPolicy((T.CASE_PRESENTATION, T.REASONING_ANSWER, T.CLINICAL_ACTION, T.PHYSICAL_EXAM, T.MESSAGE), ("vital_signs", "investigations", "key_findings", "red_flags", "management_principles")),
    "MINICEX-COMM-PROF": CriterionPolicy((T.MESSAGE,), ("concerns", "expectations")),
    "MINICEX-ORG-TIME": CriterionPolicy(tuple(T), ()),
    "MINICEX-GLOBAL": CriterionPolicy(tuple(T), ("case_summary",)),
}

def require_policy(code: str) -> CriterionPolicy:
    if code not in POLICIES:
        raise ValueError(f"Mini-CEX criterion has no assessment policy: {code}")
    return POLICIES[code]

def build_evaluation_input(*, session, rubric, record, interactions, case_config=None, config_catalog=None, presentation_timed_out=False) -> EvaluationInput:
    if session.assessment_type != AssessmentType.MINI_CEX or rubric.assessment_type != AssessmentType.MINI_CEX:
        raise ValueError("Mini-CEX assessment requires Mini-CEX session and rubric")
    if (
        session.rubric_id != rubric.id or session.rubric_version != rubric.version
        or session.medical_record_id != record.id or session.medical_record_version != record.version
    ):
        raise ValueError("Pinned rubric or medical record version does not match")
    criteria = rubric.criterias
    for criterion in criteria:
        require_policy(criterion.criterion_code)
    config_ref = getattr(session, "case_minicex_config_ref", None)
    definitions = {}
    if config_ref:
        if (case_config is None or case_config.id != config_ref.config_id or case_config.version != config_ref.version
                or case_config.medical_record_id != record.id or case_config.medical_record_version != record.version
                or case_config.rubric_id != rubric.id or case_config.rubric_version != rubric.version):
            raise ValueError("Pinned Mini-CEX case config does not match session sources")
        effective = []
        for criterion in criteria:
            matching_criterion = next(
                (c for c in getattr(case_config, "criterias", []) if c.criterion_code == criterion.criterion_code),
                None
            )
            items = getattr(matching_criterion, "observations", None) or getattr(case_config, "observations", None) or []
            if not isinstance(items, list):
                items = []
            obs_for_criterion = [item for item in items if getattr(item, "criterion_code", criterion.criterion_code) == criterion.criterion_code]
            if not obs_for_criterion:
                effective.append(criterion.model_copy(update={"weight": 1}))
            for item in obs_for_criterion:
                item_dict = item.model_dump(mode="json")
                item_dict["criterion_code"] = criterion.criterion_code
                definitions[item.code] = item_dict
                effective.append(criterion.model_copy(update={
                    "criterion_code": item.code, "name": item.description,
                    "description": criterion.description + "\n" + item.description,
                    "levels": item.levels, "weight": item.weight,
                    "irt": None,
                }))
        criteria = effective

    ordered = sorted(interactions, key=lambda item: item.sequence_number)
    if any(item.session_id != session.id for item in ordered):
        raise ValueError("Interaction belongs to another session")
    
    sequences = [item.sequence_number for item in ordered]
    if len(sequences) != len(set(sequences)):
        raise ValueError("Duplicate interaction sequence numbers")
    
    presentations = [item for item in ordered
        if item.source_type == InteractionActor.LEARNER
        and item.phase == AssessmentPhase.CASE_PRESENTATION
        and item.interaction_type == T.CASE_PRESENTATION]
    if not presentations and not presentation_timed_out:
        raise ValueError("Submitted case presentation is required")
    
    current = presentations[-1] if presentations else None
    selected = [item for item in ordered
        if (current is None or item.sequence_number <= current.sequence_number)
        and (item.phase == AssessmentPhase.CLINICAL_ENCOUNTER or (current is not None and item.id == current.id))]
    
    evidence = [EvaluationEvidence(
        evidence_id=f"e{item.sequence_number}", source_id=str(item.id),
        source_type=item.source_type.value, content=item.content,
        citable=item.source_type == InteractionActor.LEARNER,
        metadata={**({key: deepcopy(value) for key, value in (getattr(item, "metadata", {}) or {}).items()
                     if key in {"lookup", "request_interaction_id", "case_minicex_config_ref", "parser_version"}}
                    if item.source_type == InteractionActor.SYSTEM else {}),
                  "session_id": str(session.id), "sequence_number": item.sequence_number,
                  "phase": item.phase.value, "interaction_type": item.interaction_type.value},
    ) for item in selected]

    case = MiniCEXContextBuilder.build_assessor_case(record).model_dump(mode="json", exclude_none=True)
    if config_catalog is None and config_ref:
        config_catalog = {item.action_code: item for item in case_config.actions}
    facts = build_lookup_facts(record.clinical_examination.objective_finding) if hasattr(record, "clinical_examination") else []
    base_actions = []
    for code, definition in (config_catalog or {}).items():
        matches = [fact for fact in facts if fact.action_code == code and fact.type == definition.type
                   and set(fact.qualifiers) == set(definition.qualifiers)
                   and all(value in definition.qualifiers[key] for key, value in fact.qualifiers.items())]
        if matches:
            base_actions.append({"action_code": code, "type": definition.type, "name": definition.name,
                                 "scopes": [{"qualifiers": fact.qualifiers, "fact_ids": [fact.fact_id]} for fact in matches]})
    return EvaluationInput(
        session_id=str(session.id), assessment_type=session.assessment_type,
        rubric_id=str(rubric.id), rubric_version=rubric.version,
        input_revision=f"{session.version}:{current.id if current else 'TIMED_OUT_EMPTY'}", policy_version=POLICY_VERSION,
        criteria=criteria, evidence=evidence,
        reference_data={"medical_record_id": str(record.id), "medical_record_version": record.version,
                        "case_minicex_config_ref": config_ref.model_dump(mode="json") if config_ref else None,
                        "case_observations": definitions,
                        "rubric_criteria": [item.model_dump(mode="json") for item in rubric.criterias],
                        "grading_reference": case_config.grading_reference.model_dump() if case_config else {},
                        "presentation_submitted": current is not None,
                        "base_actions": base_actions,
                        "case": case},
    )

async def prepare_criterion(snapshot: EvaluationInput, criterion: AssessmentCriterion) -> CriterionInput:
    observation = snapshot.reference_data.get("case_observations", {}).get(criterion.criterion_code, {})
    parent_code = observation.get("criterion_code", criterion.criterion_code)
    policy = require_policy(parent_code)
    selected = set()
    for index, item in enumerate(snapshot.evidence):
        if item.citable and item.metadata["interaction_type"] in policy.interaction_types:
            selected.add(index)
            for neighbor in (index - 1, index + 1):
                if (0 <= neighbor < len(snapshot.evidence) and not snapshot.evidence[neighbor].citable
                    and snapshot.evidence[neighbor].source_type != InteractionActor.SYSTEM):
                    selected.add(neighbor)

    requests = {item.source_id: item for index, item in enumerate(snapshot.evidence)
                if index in selected and item.citable}
    lookup_outcomes = []
    linked_requests = set()
    for index, item in enumerate(snapshot.evidence):
        if item.source_type != InteractionActor.SYSTEM:
            continue
        request = requests.get(item.metadata.get("request_interaction_id"))
        if request is None or request.metadata["sequence_number"] >= item.metadata["sequence_number"]:
            continue
        actions = (item.metadata.get("lookup") or {}).get("actions")
        if not isinstance(actions, list):
            continue
        if item.metadata.get("case_minicex_config_ref") != snapshot.reference_data.get("case_minicex_config_ref"):
            continue
        selected.add(index)
        linked_requests.add(request.source_id)
        for action in actions:
            if not isinstance(action, dict):
                continue
            if parent_code == "MINICEX-EXAM" and action.get("type") not in {"PHYSICAL_EXAM", "VITAL_SIGN"}:
                continue
            verified = (action.get("intent") == "REQUEST" and action.get("status") == "EXECUTED"
                        and bool(action.get("fact_ids")) and bool(action.get("result"))
                        and bool(action.get("source_text")) and action["source_text"] in request.content)
            lookup_outcomes.append({
                "request_evidence_id": request.evidence_id, "outcome_evidence_id": item.evidence_id,
                **{key: deepcopy(action.get(key)) for key in
                   ("action_code", "type", "intent", "qualifiers", "source_text", "status", "fact_ids", "result", "in_config")},
                "execution_verified": verified,
                "parser_version": item.metadata.get("parser_version"),
                "case_minicex_config_ref": item.metadata.get("case_minicex_config_ref"),
            })

    evidence = [item for index, item in enumerate(snapshot.evidence) if index in selected]
    case = snapshot.reference_data["case"]

    fields = {**case, **snapshot.reference_data.get("grading_reference", {})}
    fields["concerns"] = case["patient"].get("concerns", [])
    fields["expectations"] = case["patient"].get("expectations", [])

    reference = {key: fields[key] for key in policy.reference_fields if key in fields}
    if observation:
        reference["case_observation"] = {key: value for key, value in observation.items() if key != "levels"}
    rules = {
        "presentation_submitted": snapshot.reference_data.get("presentation_submitted", True),
        "required_in_presentation": observation.get("required_in_presentation", False),
        "reliable_learner_timing_available": False,
        "physical_skill_directly_observed": False,
        "selected_evidence_count": len(evidence),
        "snapshot_evidence_count": len(snapshot.evidence),
        "clinical_lookup_outcomes": lookup_outcomes,
        "base_actions": [item for item in snapshot.reference_data.get("base_actions", [])
                         if parent_code != "MINICEX-EXAM"
                         or item["type"] in {"PHYSICAL_EXAM", "VITAL_SIGN"}],
        "lookup_limitations": [
            {"request_evidence_id": item.evidence_id, "reason": "Missing linked lookup metadata; execution cannot be verified"}
            for item in requests.values()
            if item.metadata["interaction_type"] in {T.PHYSICAL_EXAM, T.CLINICAL_ACTION}
            and item.source_id not in linked_requests
        ],
        "learner_actions": [
            {"evidence_id": item.evidence_id, "type": item.metadata["interaction_type"]}
            for item in evidence if item.citable
            and item.metadata["interaction_type"] in {T.PHYSICAL_EXAM, T.CLINICAL_ACTION}
        ],
    }
    
    return CriterionInput(
        criterion=criterion, evidence=evidence, reference_data=reference, rule_findings=rules,
        assessable=criterion.assessable_in_text,
        limitation=None if criterion.assessable_in_text else "Criterion cannot be assessed in text simulation",
    )
