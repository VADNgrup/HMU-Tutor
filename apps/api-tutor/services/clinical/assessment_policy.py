from dataclasses import dataclass
from models.clinical.enums import AssessmentPhase, SessionStatus

@dataclass(frozen=True)
class WorkflowState:
    status: SessionStatus
    phase: AssessmentPhase
    step: str

@dataclass(frozen=True)
class TransitionSpec:
    action: str
    source: WorkflowState
    processing_step: str
    target: WorkflowState
    requires_execution: bool
    allowed_actor_types: frozenset[str]
