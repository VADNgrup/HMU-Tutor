import asyncio
import logging

from helpers import SessionHelper
from models.enums import SessionStatus
from service.exam.session_service import SessionService

logger = logging.getLogger(__name__)


class Worker:
    def __init__(self):
        self.session_helper = SessionHelper()
        self.session_service = SessionService()

    async def run_once(self):
        sessions = await self.session_helper.get_all({"status": SessionStatus.IN_PROGRESS}, limit=1000)
        for session in sessions:
            try:
                await self.session_service.current_station(session.id)
            except Exception:
                logger.exception("Failed to proceed session %s", session.id)

        finalizing_sessions = await self.session_helper.get_all({"status": SessionStatus.FINALIZING}, limit=100)
        for session in finalizing_sessions:
            try:
                await self.session_service.evaluation_service.evaluate_session(session.id)
            except Exception:
                logger.exception("Failed to evaluate finalizing session %s", session.id)

    async def run_forever(self, interval_seconds=30):
        while True:
            await self.run_once()
            await asyncio.sleep(interval_seconds)
