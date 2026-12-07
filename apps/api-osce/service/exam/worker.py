import asyncio
import logging
from datetime import datetime, timedelta

from helpers import SessionHelper
from models.enums import SessionStatus
from service.exam.session_service import SessionService
from models.session import Session
from models.station_attempt import StationAttempt
from models.result import BaseResult
from models.message import Message
from service.media.media_service import MediaAssetService

logger = logging.getLogger(__name__)


class Worker:
    def __init__(self):
        self.session_helper = SessionHelper()
        self.session_service = SessionService()

    async def run_once(self):
        preparing = await Session.find({"initialization_state": "PREPARING", "allocation_lease_until": {"$lte": datetime.utcnow()}}).limit(100).to_list()
        for session in preparing:
            await self.session_service.recover_preparation(session)
        # A fenced writer may have inserted late, after its claim was failed.
        prepared_ids = await StationAttempt.get_motor_collection().distinct("session_id", {"status": "NOT_STARTED", "allocation_token": {"$ne": None}})
        for session in await Session.find({"_id": {"$in": prepared_ids}, "initialization_state": "FAILED"}).limit(100).to_list():
            await StationAttempt.find({"session_id": session.id, "status": "NOT_STARTED"}).delete()
        await self.cleanup_previews()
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

    async def cleanup_previews(self):
        previews = await Session.find({"purpose": "PREVIEW", "created_at": {"$lt": datetime.utcnow() - timedelta(hours=24)}}).limit(100).to_list()
        for session in previews:
            attempts = await StationAttempt.find({"session_id": session.id}).to_list()
            ids = [attempt.id for attempt in attempts]
            await Message.find({"attempt_id": {"$in": ids}}).delete()
            await BaseResult.find({"session_id": session.id}, with_children=True).delete()
            await StationAttempt.find({"session_id": session.id}).delete()
            if await MediaAssetService().cleanup_preview_audio(session.id):
                await Session.find_one({"_id": session.id, "purpose": "PREVIEW"}).delete()

    async def run_forever(self, interval_seconds=30):
        while True:
            await self.run_once()
            await asyncio.sleep(interval_seconds)
