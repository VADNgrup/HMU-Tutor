from models.clinical.enums import AssessmentPhase, InteractionActor, InteractionType
from .context_builder import MiniCEXContextBuilder


def build_evaluation_context(session, record, config, interactions, *, timed_out=False):
    ref = session.case_minicex_config_ref
    if (ref is None or config.id != ref.config_id or config.version != ref.version
            or record.id != session.medical_record_id or record.version != session.medical_record_version
            or config.medical_record_id != record.id or config.medical_record_version != record.version):
        raise ValueError("Pinned Mini-CEX config or medical record does not match session")
    
    ordered = sorted(interactions, key=lambda item: item.sequence_number)
    if any(item.session_id != session.id for item in ordered):
        raise ValueError("Interaction belongs to another session")
    
    presentations = [item for item in ordered if item.source_type == InteractionActor.LEARNER
                     and item.phase == AssessmentPhase.CASE_PRESENTATION
                     and item.interaction_type == InteractionType.CASE_PRESENTATION]
    timed_out = timed_out or getattr(session, "phase_outcomes", {}).get(AssessmentPhase.CASE_PRESENTATION) == "TIMED_OUT"
    if not presentations and not timed_out:
        raise ValueError("Submitted case presentation is required")
    
    current = presentations[-1] if presentations else None
    selected = [item for item in ordered
                if (current is None or item.sequence_number <= current.sequence_number)
                and (item.phase == AssessmentPhase.CLINICAL_ENCOUNTER or (current and item.id == current.id))]
    return {
        "case": MiniCEXContextBuilder.build_assessor_case(record).model_dump(mode="json", exclude_none=True),
        "grading_reference": config.grading_reference.model_dump(),
        "presentation_submitted": current is not None,
        "transcript": [{"evidence_id": str(item.id) if item.source_type == InteractionActor.LEARNER else None,
                        "source_type": item.source_type.value, "phase": item.phase.value,
                        "interaction_type": item.interaction_type.value, "content": item.content,
                        "metadata": {key: value for key, value in item.metadata.items()
                                     if key in {"lookup", "request_interaction_id"}}} for item in selected],
    }, selected
