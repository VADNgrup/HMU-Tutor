import asyncio
import logging
from core.context import UnifiedContext
from models.clinical.assessment_session import ClinicalAssessmentSession
from models.clinical.enums import SessionStatus
from services.clinical import assessment_result_service, mini_cex_timing_service as timing
from services.clinical.errors import AssessmentVersionConflictError, InvalidAssessmentStateError
from services.clinical.mini_cex_policy import MiniCEXAction
from services.clinical.mini_cex_workflow_service import MiniCEXWorkflowService

logger = logging.getLogger(__name__)
TIMEOUT_ACTIONS = {
    "clinical_encounter": MiniCEXAction.FINISH_ENCOUNTER,
    "case_presentation": MiniCEXAction.SUBMIT_CASE_PRESENTATION,
    "self_assessment": MiniCEXAction.SUBMIT_SELF_ASSESSMENT,
    "reflection": MiniCEXAction.SUBMIT_REFLECTION,
}

async def expire_session(session: ClinicalAssessmentSession) -> None:
    if session.status != SessionStatus.IN_PROGRESS or not timing.is_expired(session):
        return
    key = timing.PHASE_TIMERS.get(session.phase)
    if key is None or session.step != timing.READY_STEPS[key]:
        return  # Let the current request finish before changing phase.
    workflow = MiniCEXWorkflowService()
    values = getattr(session.drafts, key, {})
    action = TIMEOUT_ACTIONS[key]
    content = values.get("content", "").strip() if key == "case_presentation" else None
    reservation = await workflow.reserve(
        session_id=str(session.id), action=action, actor_id=str(session.learner_id),
        actor_type="LEARNER", expected_version=session.version, content=content or None,
        timed_out=True, expected_draft_revision=session.draft_revision,
    )
    try:
        if key == "case_presentation":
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
        "assessment_type": "MINI_CEX", "status": SessionStatus.IN_PROGRESS.value,
        "phase_expires_at": {"$ne": None, "$lte": timing.utc_now()},
        "step": {"$in": list(timing.READY_STEPS.values())},
    }).sort("phase_expires_at").limit(15).to_list()
    for session in sessions:
        try:
            await expire_session(session)
        except (AssessmentVersionConflictError, InvalidAssessmentStateError):
            continue  # Another worker or API request won the reservation.
        except Exception:
            logger.exception("Failed to expire Mini-CEX session %s", session.id)

async def run_expiry_loop() -> None:
    while True:
        try:
            await expire_sessions()
        except Exception:
            logger.exception("Failed to scan expired Mini-CEX sessions")
        await asyncio.sleep(5)
