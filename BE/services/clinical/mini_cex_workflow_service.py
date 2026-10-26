from dataclasses import dataclass
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.assessment_interaction import ClinicalAssessmentInteraction
from models.clinical.enums import AssessmentType, InteractionActor, InteractionType, SessionStatus
from services.clinical import assessment_interaction_service, assessment_session_service
from services.clinical.errors import AssessmentPermissionError, AssessmentValidationError, InvalidAssessmentStateError
from services.clinical.mini_cex_policy import MiniCEXAction, TransitionSpec, get_allowed_actions, get_transition, TRANSITIONS
from services.clinical import mini_cex_timing_service as timing

@dataclass(frozen=True)
class WorkflowReservation:
    session: ClinicalAssessmentSession
    transition: TransitionSpec
    reserved_version: int
    learner_interaction_id: str | None = None

class MiniCEXWorkflowService:

    async def complete_reserved(
        self,
        *,
        session_id: str,
        action: MiniCEXAction,
        reserved_version: int,
    ) -> ClinicalAssessmentSession:
        session = await assessment_session_service.get_session(session_id)
        transition = next(
            (
                item for item in TRANSITIONS.values()
                if item.action == action and item.processing_step == session.step
            ),
            None,
        )
        if transition is None:
            raise InvalidAssessmentStateError("Reserved Mini-CEX transition not found")
        return await assessment_session_service.complete_transition(
            session_id=session_id,
            expected_version=reserved_version,
            processing_step=transition.processing_step,
            target_phase=transition.target.phase,
            target_step=transition.target.step,
            target_status=transition.target.status,
            mark_started=action == MiniCEXAction.START_ENCOUNTER,
        )

    async def fail_reserved(
        self,
        *,
        session_id: str,
        action: MiniCEXAction,
        reserved_version: int,
    ) -> None:
        session = await assessment_session_service.get_session(session_id)
        transition = next(
            (
                item for item in TRANSITIONS.values()
                if item.action == action and item.processing_step == session.step
            ),
            None,
        )
        if transition is None:
            return
        await assessment_session_service.restore_transition(
            session_id=session_id,
            expected_version=reserved_version,
            processing_step=transition.processing_step,
            source_phase=transition.source.phase,
            source_step=transition.source.step,
        )

    async def get_allowed_actions(
        self,
        *,
        session_id: str,
        actor_id: str,
        actor_type: str,
    ) -> list[MiniCEXAction]:
        session = await assessment_session_service.get_session(session_id)
        if session.assessment_type != AssessmentType.MINI_CEX:
            raise AssessmentValidationError("Session is not a Mini-CEX assessment")

        self._check_actor_access(
            session=session,
            actor_id=actor_id,
            actor_type=actor_type,
        )

        if timing.is_expired(session):
            return []
        return get_allowed_actions(
            status=session.status,
            phase=session.phase,
            step=session.step,
            actor_type=actor_type,
        )

    async def reserve(
        self,
        *,
        session_id: str,
        action: MiniCEXAction,
        actor_id: str,
        actor_type: str,
        expected_version: int,
        content: str | None = None,
        timed_out: bool = False,
        expected_draft_revision: int | None = None,
    ) -> WorkflowReservation:
        session = await assessment_session_service.get_session(session_id)

        if session.assessment_type != AssessmentType.MINI_CEX:
            raise AssessmentValidationError("Session is not a Mini-CEX assessment")

        self._check_actor_access(
            session=session,
            actor_id=actor_id,
            actor_type=actor_type,
        )

        transition = get_transition(
            status=session.status,
            phase=session.phase,
            step=session.step,
            action=action,
        )

        if transition is None:
            raise InvalidAssessmentStateError(
                f"Action {action.value} is not allowed from "
                f"{session.phase.value}/{session.step}"
            )

        if actor_type not in transition.allowed_actor_types:
            raise AssessmentPermissionError(
                f"Actor type {actor_type} cannot perform "
                f"{action.value}"
            )

        reserved = await assessment_session_service.reserve_transition(
            session_id=session_id,
            expected_version=expected_version,
            expected_status=transition.source.status,
            expected_phase=transition.source.phase,
            expected_step=transition.source.step,
            processing_step=transition.processing_step,
            timed_out=timed_out,
            expected_draft_revision=expected_draft_revision,
            presentation_content=content if action == MiniCEXAction.SUBMIT_CASE_PRESENTATION else None,
        )

        interaction_id = None
        try:
            if content is not None:
                timeout_key = (f"{reserved.phase.value}:{reserved.phase_expires_at.isoformat()}"
                               if timed_out and reserved.phase_expires_at else None)
                interaction = await ClinicalAssessmentInteraction.find_one({
                    "session_id": reserved.id, "metadata.timeout_key": timeout_key,
                }) if timeout_key else None
                if interaction is None:
                    interaction = await assessment_interaction_service.append_interaction(
                        session_id=reserved.id,
                        phase=transition.source.phase,
                        source_type=InteractionActor.LEARNER,
                        source_user_id=actor_id,
                        interaction_type=self._interaction_type(action),
                        content=content,
                        metadata={"timeout_key": timeout_key} if timeout_key else None,
                    )
                interaction_id = str(interaction.id)

        except Exception:
            # reserved.version là version sau atomic reservation.
            await assessment_session_service.restore_transition(
                session_id=session_id,
                expected_version=reserved.version,
                processing_step=transition.processing_step,
                source_phase=transition.source.phase,
                source_step=transition.source.step,
            )
            raise

        return WorkflowReservation(
            session=reserved,
            transition=transition,
            reserved_version=reserved.version,
            learner_interaction_id=interaction_id,
        )

    async def complete(self, reservation: WorkflowReservation) -> ClinicalAssessmentSession:
        return await assessment_session_service.complete_transition(
            session_id=str(reservation.session.id),
            expected_version=reservation.reserved_version,
            processing_step=(reservation.transition.processing_step),
            target_phase=reservation.transition.target.phase,
            target_step=reservation.transition.target.step,
            target_status=reservation.transition.target.status,
            mark_started=(reservation.transition.action == MiniCEXAction.START_ENCOUNTER),
        )

    async def fail(
        self,
        reservation: WorkflowReservation,
    ) -> None:
        await assessment_session_service.restore_transition(
            session_id=str(reservation.session.id),
            expected_version=reservation.reserved_version,
            processing_step=(reservation.transition.processing_step),
            source_phase=reservation.transition.source.phase,
            source_step=reservation.transition.source.step,
        )

    def _check_actor_access(
        self,
        *,
        session: ClinicalAssessmentSession,
        actor_id: str,
        actor_type: str,
    ) -> None:
        if actor_type == "LEARNER":
            if str(session.learner_id) != actor_id:
                raise AssessmentPermissionError("Learner does not own this session")
            return

        if actor_type == "TEACHER":
            if (session.assessor_id is None or str(session.assessor_id) != actor_id):
                raise AssessmentPermissionError("Teacher is not assigned to this session")
            return

        raise AssessmentPermissionError("Unsupported actor type")

    def _interaction_type(
        self,
        action: MiniCEXAction,
    ) -> InteractionType:
        mapping = {
            MiniCEXAction.PATIENT_MESSAGE:
                InteractionType.MESSAGE,
            MiniCEXAction.PHYSICAL_EXAM:
                InteractionType.PHYSICAL_EXAM,
            MiniCEXAction.REQUEST_INVESTIGATION:
                InteractionType.CLINICAL_ACTION,
            MiniCEXAction.SUBMIT_CASE_PRESENTATION:
                InteractionType.CASE_PRESENTATION,
        }

        interaction_type = mapping.get(action)

        if interaction_type is None:
            raise AssessmentValidationError(f"Action {action.value} has no learner interaction")
        
        return interaction_type
