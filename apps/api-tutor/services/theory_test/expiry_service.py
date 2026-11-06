import asyncio
import logging
from models.theory_test.session import SessionStatus, TheoryTestSession
from services.theory_test.session_service import finalize_if_expired, utc_now

logger = logging.getLogger(__name__)

async def expire_sessions() -> None:
    sessions = await TheoryTestSession.find({
        "status": SessionStatus.IN_PROGRESS.value,
        "expires_at": {"$ne": None, "$lte": utc_now()},
    }).sort("expires_at").limit(100).to_list()
    for session in sessions:
        try:
            await finalize_if_expired(session)
        except Exception:
            logger.exception("Failed to submit expired theory session %s", session.id)

async def run_expiry_loop() -> None:
    while True:
        try:
            await expire_sessions()
        except Exception:
            logger.exception("Failed to scan expired theory sessions")
        await asyncio.sleep(15)
