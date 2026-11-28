from abc import ABC, abstractmethod
from dataclasses import dataclass, replace
from enum import Enum
from types import ModuleType
from typing import Generic, TypeVar
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import AssessmentType
from services.clinical import assessment_session_service, assessment_timing_service as timing
from services.clinical.assessment_policy import TransitionSpec
from services.clinical.errors import AssessmentPermissionError, AssessmentValidationError, InvalidAssessmentStateError

ActionT = TypeVar("ActionT", bound=Enum)

@dataclass(frozen=True)
class WorkflowReservation:
    session: ClinicalAssessmentSession
    transition: TransitionSpec
    reserved_version: int
    learner_interaction_id: str | None = None
    timed_out: bool = False

@dataclass(frozen=True)
class WorkflowInput:
    content: str | None = None
    presentation_content: str | None = None
    presentation_values: dict[str, str] | None = None
    existing_interaction: ClinicalAssessmentInteraction | None = None

class AssessmentWorkflowService(ABC, Generic[ActionT]):
    assessment_type: AssessmentType
    policy: ModuleType
    start_action: ActionT

    async def _get_session(self, session_id: str) -> ClinicalAssessmentSession:
        session = await assessment_session_service.get_session(session_id)
        if session.assessment_type != self.assessment_type:
            raise AssessmentValidationError(f"Session is not a {self.assessment_type.value} assessment")
        return session

    async def _check_actor_access(
        self, *, session: ClinicalAssessmentSession, actor_id: str, actor_type: str,
    ) -> None:
        if actor_type == "LEARNER":
            if str(session.learner_id) != actor_id:
                raise AssessmentPermissionError("Learner does not own this session")
            return
        if actor_type == "TEACHER":
            from services.class_.teacher_access import can_view_learner
            if not await can_view_learner(actor_id, session.learner_id):
                raise AssessmentPermissionError("Teacher is not in the learner class")
            return
        raise AssessmentPermissionError("Unsupported actor type")

    async def get_allowed_actions(
        self, *, session_id: str, actor_id: str, actor_type: str,
    ) -> list[ActionT]:
        session = await self._get_session(session_id)
        await self._check_actor_access(session=session, actor_id=actor_id, actor_type=actor_type)
        if timing.is_expired(session):
            return []
        return self.policy.get_allowed_actions(
            status=session.status, phase=session.phase, step=session.step, actor_type=actor_type,
        )

    async def reserve(
        self, *, session_id: str, action: ActionT, actor_id: str, actor_type: str,
        expected_version: int, content: str | None = None,
        presentation_values: dict[str, str] | None = None,
        timed_out: bool = False, expected_draft_revision: int | None = None,
    ) -> WorkflowReservation:
        session = await self._get_session(session_id)
        await self._check_actor_access(session=session, actor_id=actor_id, actor_type=actor_type)
        transition = self.policy.get_transition(
            status=session.status, phase=session.phase, step=session.step, action=action,
        )
        if transition is None:
            raise InvalidAssessmentStateError(
                f"Action {action.value} is not allowed from {session.phase.value}/{session.step}"
            )
        if actor_type not in transition.allowed_actor_types:
            raise AssessmentPermissionError(f"Actor type {actor_type} cannot perform {action.value}")

        prepared = await self._prepare_input(
            session=session, action=action, content=content,
            presentation_values=presentation_values, timed_out=timed_out,
        )
        reserved = await assessment_session_service.reserve_transition(
            session_id=session_id, expected_version=expected_version,
            expected_status=transition.source.status, expected_phase=transition.source.phase,
            expected_step=transition.source.step, processing_step=transition.processing_step,
            timed_out=timed_out, expected_draft_revision=expected_draft_revision,
            presentation_content=prepared.presentation_content,
            presentation_values=prepared.presentation_values,
        )
        reservation = WorkflowReservation(
            session=reserved, transition=transition, reserved_version=reserved.version, timed_out=timed_out,
        )
        try:
            interaction = await self._record_input(
                reservation=reservation, prepared=prepared, actor_id=actor_id, timed_out=timed_out,
            )
        except BaseException:
            await self.fail(reservation)
            raise
        return replace(reservation, learner_interaction_id=str(interaction.id) if interaction else None)

    async def complete(self, reservation: WorkflowReservation) -> ClinicalAssessmentSession:
        return await assessment_session_service.complete_transition(
            session_id=str(reservation.session.id), expected_version=reservation.reserved_version,
            processing_step=reservation.transition.processing_step,
            target_phase=reservation.transition.target.phase, target_step=reservation.transition.target.step,
            target_status=reservation.transition.target.status,
            mark_started=reservation.transition.action == self.start_action,
            timed_out=reservation.timed_out,
        )

    async def fail(self, reservation: WorkflowReservation) -> None:
        await assessment_session_service.restore_transition(
            session_id=str(reservation.session.id), expected_version=reservation.reserved_version,
            processing_step=reservation.transition.processing_step,
            source_phase=reservation.transition.source.phase, source_step=reservation.transition.source.step,
        )

    async def _load_reservation(
        self, *, session_id: str, action: ActionT, reserved_version: int,
    ) -> WorkflowReservation | None:
        session = await self._get_session(session_id)
        transition = next((
            item for item in self.policy.TRANSITIONS.values()
            if item.action == action and item.processing_step == session.step
            and item.source.phase == session.phase and item.source.status == session.status
        ), None)
        if transition is None:
            return None
        return WorkflowReservation(session=session, transition=transition, reserved_version=reserved_version)

    async def complete_reserved(
        self, *, session_id: str, action: ActionT, reserved_version: int, timed_out: bool = False,
    ) -> ClinicalAssessmentSession:
        reservation = await self._load_reservation(
            session_id=session_id, action=action, reserved_version=reserved_version,
        )
        if reservation is None:
            raise InvalidAssessmentStateError("Reserved assessment transition not found")
        return await self.complete(replace(reservation, timed_out=timed_out))

    async def fail_reserved(self, *, session_id: str, action: ActionT, reserved_version: int) -> None:
        reservation = await self._load_reservation(
            session_id=session_id, action=action, reserved_version=reserved_version,
        )
        if reservation is not None:
            await self.fail(reservation)

    @abstractmethod
    async def _prepare_input(
        self, *, session: ClinicalAssessmentSession, action: ActionT,
        content: str | None, presentation_values: dict[str, str] | None, timed_out: bool,
    ) -> WorkflowInput:
        ...

    @abstractmethod
    async def _record_input(
        self, *, reservation: WorkflowReservation, prepared: WorkflowInput, actor_id: str, timed_out: bool,
    ) -> ClinicalAssessmentInteraction | None:
        ...

def get_workflow(assessment_type: AssessmentType) -> AssessmentWorkflowService:
    from services.clinical.cbd_workflow_service import CBDWorkflowService
    from services.clinical.mini_cex_workflow_service import MiniCEXWorkflowService

    if assessment_type == AssessmentType.MINI_CEX:
        return MiniCEXWorkflowService()
    if assessment_type == AssessmentType.CBD:
        return CBDWorkflowService()
    raise AssessmentValidationError(f"Assessment workflow is not implemented: {assessment_type.value}")
