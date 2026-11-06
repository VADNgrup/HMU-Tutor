import asyncio
import logging
from core.context import UnifiedContext
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import AssessmentType, SessionStatus
from services.clinical import assessment_result_service, assessment_timing_service as timing
from services.clinical.assessment_workflow_service import get_workflow
from services.clinical.cbd_policy import CBDAction
from services.clinical.errors import AssessmentVersionConflictError, InvalidAssessmentStateError
from services.clinical.mini_cex_policy import MiniCEXAction

logger = logging.getLogger(__name__)
TIMEOUT_ACTIONS = {
    AssessmentType.MINI_CEX: {
        "clinical_encounter": MiniCEXAction.FINISH_ENCOUNTER,
        "case_presentation": MiniCEXAction.SUBMIT_CASE_PRESENTATION,
        "self_assessment": MiniCEXAction.SUBMIT_SELF_ASSESSMENT,
        "reflection": MiniCEXAction.SUBMIT_REFLECTION,
    },
    AssessmentType.CBD: {
        "case_presentation": CBDAction.SUBMIT_CASE_PRESENTATION,
    },
}

async def expire_session(session: ClinicalAssessmentSession) -> None:
    if session.status != SessionStatus.IN_PROGRESS or not timing.is_expired(session):
        return
    key = timing.timer_key(session.assessment_type, session.phase, session.step)
    action = TIMEOUT_ACTIONS.get(session.assessment_type, {}).get(key)
    if action is None:
        return  # Let the current request finish before changing phase.
    workflow = get_workflow(session.assessment_type)
    values = getattr(session.drafts, key, {})
    content = values.get("content", "").strip() if key == "case_presentation" else None
    submission = ({"presentation_values": values} if session.assessment_type == AssessmentType.CBD
                  else {"content": content or None})
    reservation = await workflow.reserve(
        session_id=str(session.id), action=action, actor_id=str(session.learner_id),
        actor_type="LEARNER", expected_version=session.version,
        timed_out=True, expected_draft_revision=session.draft_revision, **submission,
    )
    try:
        if reservation.transition.requires_execution:
            from runtime.dependencies import get_execution_orchestrator
            await get_execution_orchestrator().start(
                context=UnifiedContext(
                    session_id=str(session.id), user_id=str(session.learner_id),
                    active_capability="clinical_assessment", action=action.value,
                    user_message=content or "",
                    metadata={"reserved_version": reservation.reserved_version, "timed_out": True,
                              "request_interaction_id": reservation.learner_interaction_id},
                ),
                idempotency_key=f"timeout:{session.id}:{reservation.reserved_version}",
            )
            return
        if key in {"self_assessment", "reflection"}:
            await assessment_result_service.save_timed_out_submission(
                session=reservation.session, key=key, values=values,
            )
        await workflow.complete(reservation)
    except BaseException:
        await workflow.fail(reservation)
        raise

async def expire_sessions() -> None:
    sessions = await ClinicalAssessmentSession.find({
        "assessment_type": {"$in": [kind.value for kind in TIMEOUT_ACTIONS]},
        "status": SessionStatus.IN_PROGRESS.value,
        "phase_expires_at": {"$ne": None, "$lte": timing.utc_now()},
        "step": {"$in": list({step for states in timing.TIMED_STATES.values() for _, step in states})},
    }).sort("phase_expires_at").limit(15).to_list()
    for session in sessions:
        try:
            await expire_session(session)
        except (AssessmentVersionConflictError, InvalidAssessmentStateError):
            continue  # Another worker or API request won the reservation.
        except Exception:
            logger.exception("Failed to expire assessment session %s", session.id)

async def run_expiry_loop() -> None:
    while True:
        try:
            await expire_sessions()
        except Exception:
            logger.exception("Failed to scan expired assessment sessions")
        await asyncio.sleep(5)
