from enum import Enum
from models.clinical.enums import AssessmentPhase, SessionStatus
from services.clinical.assessment_policy import TransitionSpec, WorkflowState

class CBDAction(str, Enum):
    START_CBD = "START_CBD"
    SUBMIT_CASE_PRESENTATION = "SUBMIT_CASE_PRESENTATION"
    START_DISCUSSION = "START_DISCUSSION"
    SUBMIT_REASONING_ANSWER = "SUBMIT_REASONING_ANSWER"
    ASK_NEXT_QUESTION = "ASK_NEXT_QUESTION"
    FINISH_DISCUSSION = "FINISH_DISCUSSION"
    SUBMIT_SELF_ASSESSMENT = "SUBMIT_SELF_ASSESSMENT"
    GENERATE_FEEDBACK = "GENERATE_FEEDBACK"
    ACCEPT_ACTION_PLAN = "ACCEPT_ACTION_PLAN"
    SUBMIT_REFLECTION = "SUBMIT_REFLECTION"
    SUBMIT_TEACHER_REVIEW = "SUBMIT_TEACHER_REVIEW"

LEARNER = frozenset({"LEARNER"})
TRANSITIONS: dict[
    tuple[SessionStatus, AssessmentPhase, str, CBDAction], TransitionSpec,
] = {}

def _register(spec: TransitionSpec) -> None:
    key = (spec.source.status, spec.source.phase, spec.source.step, spec.action)
    TRANSITIONS[key] = spec

_register(
    TransitionSpec(
        action=CBDAction.START_CBD,
        source=WorkflowState(SessionStatus.DRAFT, AssessmentPhase.PREPARATION, "READY"),
        processing_step="STARTING_CBD",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS, AssessmentPhase.CASE_PRESENTATION, "AWAITING_PRESENTATION",
        ),
        requires_execution=False,
        allowed_actor_types=LEARNER,
    )
)

_register(
    TransitionSpec(
        action=CBDAction.SUBMIT_CASE_PRESENTATION,
        source=WorkflowState(
            SessionStatus.IN_PROGRESS, AssessmentPhase.CASE_PRESENTATION, "AWAITING_PRESENTATION",
        ),
        processing_step="SAVING_PRESENTATION",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS, AssessmentPhase.CASE_PRESENTATION, "PRESENTATION_SUBMITTED",
        ),
        requires_execution=False,
        allowed_actor_types=LEARNER,
    )
)

def get_transition(
    *, status: SessionStatus, phase: AssessmentPhase, step: str | None, action: CBDAction,
) -> TransitionSpec | None:
    return TRANSITIONS.get((status, phase, step, action)) if step is not None else None

def get_allowed_actions(
    *, status: SessionStatus, phase: AssessmentPhase, step: str | None, actor_type: str,
) -> list[CBDAction]:
    return [
        item.action for item in TRANSITIONS.values()
        if (item.source.status, item.source.phase, item.source.step) == (status, phase, step)
        and actor_type in item.allowed_actor_types
    ]
