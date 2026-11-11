from dataclasses import replace
from enum import Enum
from models.clinical.enums import AssessmentPhase, SessionStatus
from services.clinical.assessment_policy import TransitionSpec, WorkflowState
from services.clinical import mini_cex_policy

class CBDAction(str, Enum):
    START_DISCUSSION = "START_DISCUSSION"
    SUBMIT_REASONING_ANSWER = "SUBMIT_REASONING_ANSWER"
    FINISH_DISCUSSION = "FINISH_DISCUSSION"
    SUBMIT_SELF_ASSESSMENT = "SUBMIT_SELF_ASSESSMENT"
    GENERATE_FEEDBACK = "GENERATE_FEEDBACK"
    ACCEPT_ACTION_PLAN = "ACCEPT_ACTION_PLAN"


LEARNER = frozenset({"LEARNER"})
READY = WorkflowState(SessionStatus.DRAFT, AssessmentPhase.PREPARATION, "READY")
DISCUSSION = WorkflowState(SessionStatus.IN_PROGRESS, AssessmentPhase.CASE_DISCUSSION, "AWAITING_ANSWER")

TRANSITIONS = {}
for action, source, processing in (
    (CBDAction.START_DISCUSSION, READY, "STARTING_DISCUSSION"),
    (CBDAction.SUBMIT_REASONING_ANSWER, DISCUSSION, "GRADING_ANSWER"),
):
    spec = TransitionSpec(action, source, processing, DISCUSSION, True, LEARNER)
    TRANSITIONS[(source.status, source.phase, source.step, action)] = spec

spec = TransitionSpec(
    CBDAction.FINISH_DISCUSSION, DISCUSSION, "EVALUATION_PROCESSING",
    WorkflowState(SessionStatus.IN_PROGRESS, AssessmentPhase.SELF_ASSESSMENT, "AWAITING_SUBMISSION"),
    True, LEARNER,
)
TRANSITIONS[(DISCUSSION.status, DISCUSSION.phase, DISCUSSION.step, spec.action)] = spec

for spec in mini_cex_policy.TRANSITIONS.values():
    if spec.action.value in {action.value for action in CBDAction}:
        spec = replace(spec, action=CBDAction(spec.action.value))
        TRANSITIONS[(spec.source.status, spec.source.phase, spec.source.step, spec.action)] = spec

def get_transition(*, status, phase, step, action):
    return TRANSITIONS.get((status, phase, step, action))

def get_allowed_actions(*, status, phase, step, actor_type):
    return [spec.action for spec in TRANSITIONS.values()
            if (spec.source.status, spec.source.phase, spec.source.step) == (status, phase, step)
            and spec.action != CBDAction.FINISH_DISCUSSION
            and actor_type in spec.allowed_actor_types]
