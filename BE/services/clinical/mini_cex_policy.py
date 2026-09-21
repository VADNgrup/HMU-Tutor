from dataclasses import dataclass
from enum import Enum
from models.clinical.enums import AssessmentPhase, SessionStatus

class MiniCEXAction(str, Enum):
    START_ENCOUNTER = "START_ENCOUNTER"
    PATIENT_MESSAGE = "PATIENT_MESSAGE"
    PHYSICAL_EXAM = "PHYSICAL_EXAM"
    REQUEST_INVESTIGATION = "REQUEST_INVESTIGATION"
    FINISH_ENCOUNTER = "FINISH_ENCOUNTER"

    SUBMIT_CASE_PRESENTATION = "SUBMIT_CASE_PRESENTATION"
    SUBMIT_REASONING_ANSWER = "SUBMIT_REASONING_ANSWER"
    FINISH_REASONING = "FINISH_REASONING"

    SUBMIT_SELF_ASSESSMENT = "SUBMIT_SELF_ASSESSMENT"
    GENERATE_FEEDBACK = "GENERATE_FEEDBACK"
    ACCEPT_ACTION_PLAN = "ACCEPT_ACTION_PLAN"
    # REVISE_ACTION_PLAN = "REVISE_ACTION_PLAN" ## cần bàn thêm về quyền, tạm thời mặc định chỉ cho accept
    SUBMIT_REFLECTION = "SUBMIT_REFLECTION"
    SUBMIT_TEACHER_REVIEW = "SUBMIT_TEACHER_REVIEW"

@dataclass(frozen=True)
class WorkflowState:
    status: SessionStatus
    phase: AssessmentPhase
    step: str

@dataclass(frozen=True)
class TransitionSpec:
    action: MiniCEXAction
    source: WorkflowState
    processing_step: str # Trạng thái tạm trong lúc command đang được xử lý.
    target: WorkflowState # Trạng thái sau khi command thành công.
    requires_execution: bool # True nếu command phải chạy qua orchestrator/capability.
    allowed_actor_types: frozenset[str] # Vai trò được phép kích hoạt.

LEARNER = frozenset({"LEARNER"})
TEACHER = frozenset({"TEACHER"})
TRANSITIONS: dict[
    tuple[SessionStatus, AssessmentPhase, str, MiniCEXAction],
    TransitionSpec,
] = {}

def _register(spec: TransitionSpec) -> None:
    key = (
        spec.source.status,
        spec.source.phase,
        spec.source.step,
        spec.action,
    )
    TRANSITIONS[key] = spec


_register(
    TransitionSpec(
        action=MiniCEXAction.START_ENCOUNTER,
        source=WorkflowState(
            SessionStatus.DRAFT,
            AssessmentPhase.PREPARATION,
            "READY",
        ),
        processing_step="STARTING_ENCOUNTER",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.CLINICAL_ENCOUNTER,
            "PATIENT_INTERVIEW",
        ),
        requires_execution=True,
        allowed_actor_types=LEARNER,
    )
)

for action, processing_step in (
    (
        MiniCEXAction.PATIENT_MESSAGE,
        "PROCESSING_PATIENT_MESSAGE",
    ),
    (
        MiniCEXAction.PHYSICAL_EXAM,
        "PROCESSING_PHYSICAL_EXAM",
    ),
    (
        MiniCEXAction.REQUEST_INVESTIGATION,
        "PROCESSING_INVESTIGATION",
    ),
):
    _register(
        TransitionSpec(
            action=action,
            source=WorkflowState(
                SessionStatus.IN_PROGRESS,
                AssessmentPhase.CLINICAL_ENCOUNTER,
                "PATIENT_INTERVIEW",
            ),
            processing_step=processing_step,
            target=WorkflowState(
                SessionStatus.IN_PROGRESS,
                AssessmentPhase.CLINICAL_ENCOUNTER,
                "PATIENT_INTERVIEW",
            ),
            requires_execution=True,
            allowed_actor_types=LEARNER,
        )
    )

_register(
    TransitionSpec(
        action=MiniCEXAction.FINISH_ENCOUNTER,
        source=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.CLINICAL_ENCOUNTER,
            "PATIENT_INTERVIEW",
        ),
        processing_step="FINISHING_ENCOUNTER",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.CASE_PRESENTATION,
            "AWAITING_PRESENTATION",
        ),
        requires_execution=False,
        allowed_actor_types=LEARNER,
    )
)

_register(
    TransitionSpec(
        action=MiniCEXAction.SUBMIT_CASE_PRESENTATION,
        source=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.CASE_PRESENTATION,
            "AWAITING_PRESENTATION",
        ),
        processing_step="PROCESSING_PRESENTATION",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.CASE_PRESENTATION,
            "ASSESSOR_QUESTIONING",
        ),
        requires_execution=True,
        allowed_actor_types=LEARNER,
    )
)

_register(
    TransitionSpec(
        action=MiniCEXAction.SUBMIT_REASONING_ANSWER,
        source=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.CASE_PRESENTATION,
            "ASSESSOR_QUESTIONING",
        ),
        processing_step="PROCESSING_REASONING_ANSWER",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.CASE_PRESENTATION,
            "ASSESSOR_QUESTIONING",
        ),
        requires_execution=True,
        allowed_actor_types=LEARNER,
    )
)

_register(
    TransitionSpec(
        action=MiniCEXAction.FINISH_REASONING,
        source=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.CASE_PRESENTATION,
            "ASSESSOR_QUESTIONING",
        ),
        processing_step="EVALUATION_PROCESSING",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.SELF_ASSESSMENT,
            "AWAITING_SUBMISSION",
        ),
        requires_execution=True,
        allowed_actor_types=LEARNER,
    )
)

_register(
    TransitionSpec(
        action=MiniCEXAction.SUBMIT_SELF_ASSESSMENT,
        source=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.SELF_ASSESSMENT,
            "AWAITING_SUBMISSION",
        ),
        processing_step="SAVING_SELF_ASSESSMENT",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.FEEDBACK,
            "READY_TO_GENERATE",
        ),
        requires_execution=False,
        allowed_actor_types=LEARNER,
    )
)

_register(
    TransitionSpec(
        action=MiniCEXAction.GENERATE_FEEDBACK,
        source=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.FEEDBACK,
            "READY_TO_GENERATE",
        ),
        processing_step="GENERATING_FEEDBACK",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.ACTION_PLAN,
            "PLAN_DRAFTED",
        ),
        requires_execution=True,
        allowed_actor_types=LEARNER,
    )
)

_register(
    TransitionSpec(
        action=MiniCEXAction.ACCEPT_ACTION_PLAN,
        source=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.ACTION_PLAN,
            "PLAN_DRAFTED",
        ),
        processing_step="SAVING_ACTION_PLAN",
        target=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.DOCUMENTATION,
            "AWAITING_REFLECTION",
        ),
        requires_execution=False,
        allowed_actor_types=LEARNER,
    )
)

_register(
    TransitionSpec(
        action=MiniCEXAction.SUBMIT_REFLECTION,
        source=WorkflowState(
            SessionStatus.IN_PROGRESS,
            AssessmentPhase.DOCUMENTATION,
            "AWAITING_REFLECTION",
        ),
        processing_step="SAVING_REFLECTION",
        target=WorkflowState(
            SessionStatus.AWAITING_REVIEW,
            AssessmentPhase.TEACHER_REVIEW,
            "AWAITING_REVIEW",
        ),
        requires_execution=False,
        allowed_actor_types=LEARNER,
    )
)

_register(
    TransitionSpec(
        action=MiniCEXAction.SUBMIT_TEACHER_REVIEW,
        source=WorkflowState(
            SessionStatus.AWAITING_REVIEW,
            AssessmentPhase.TEACHER_REVIEW,
            "AWAITING_REVIEW",
        ),
        processing_step="FINALIZING_RESULT",
        target=WorkflowState(
            SessionStatus.COMPLETED,
            AssessmentPhase.COMPLETED,
            "FINALIZED",
        ),
        requires_execution=False,
        allowed_actor_types=TEACHER,
    )
)


def get_transition(
    *,
    status: SessionStatus,
    phase: AssessmentPhase,
    step: str | None,
    action: MiniCEXAction,
) -> TransitionSpec | None:
    if step is None:
        return None
    return TRANSITIONS.get((status, phase, step, action))


def get_allowed_actions(
    *,
    status: SessionStatus,
    phase: AssessmentPhase,
    step: str | None,
    actor_type: str,
) -> list[MiniCEXAction]:
    if step is None:
        return []

    actions: list[MiniCEXAction] = []

    for spec in TRANSITIONS.values():
        if (
            spec.source.status == status
            and spec.source.phase == phase
            and spec.source.step == step
            and actor_type in spec.allowed_actor_types
        ):
            actions.append(spec.action)

    return actions