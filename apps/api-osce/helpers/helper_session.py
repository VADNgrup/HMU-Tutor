from typing import Any, Dict, Optional

from beanie import PydanticObjectId

from ._mongo_base import BeanieBaseHelper
from models.session import Session
from models.enums import AttemptStatus, ResultStatus, SessionStatus, StationType
from models.station_attempt import StationAttempt
from helpers.helper_result import ResultHelper


class SessionHelper(BeanieBaseHelper[Session]):
    def __init__(self):
        super().__init__(Session)

    async def list_by_user(self, user_id: PydanticObjectId, page: int = 1, page_size: int = 20, status: Optional[SessionStatus] = None) -> Dict[str, Any]:
        query = {"user_id": user_id, "purpose": {"$ne": "PREVIEW"}, "initialization_state": {"$ne": "FAILED"}}
        if status is not None:
            query["status"] = status
        sort = [("finished_at", -1), ("started_at", -1), ("_id", -1)] if status == SessionStatus.COMPLETED else [("started_at", -1), ("_id", -1)]
        return await self.get_list_page(
            query, page=page, page_size=page_size, sort=sort,
        )

    async def increment_score(self, session_id: PydanticObjectId, delta: float) -> None:
        session = await self.model_class.get(session_id)
        if session:
            await session.update({"$inc": {"total_score": delta}})

    async def snapshot_totals(self, session_id):
        attempts = await StationAttempt.find({"session_id": session_id}).to_list()
        results = {row.attempt_id: row for row in await ResultHelper().list_by_session(session_id)}
        total, maximum, settled = 0.0, 0.0, bool(attempts)
        for attempt in attempts:
            maximum += attempt.max_score_snapshot or 0.0
            result = results.get(attempt.id)
            if attempt.status == AttemptStatus.PENDING_GRADING and result and result.status == ResultStatus.GRADED:
                await StationAttempt.find_one({"_id": attempt.id, "status": AttemptStatus.PENDING_GRADING}).update({"$set": {"status": AttemptStatus.COMPLETED}})
                attempt.status = AttemptStatus.COMPLETED
            if attempt.status == AttemptStatus.SKIPPED:
                continue
            if attempt.status != AttemptStatus.COMPLETED or not result or result.status != ResultStatus.GRADED:
                settled = False
                continue
            if attempt.station_type == StationType.PATIENT_INTERVIEW:
                total += result.awarded_score or 0.0
            elif attempt.station_type == StationType.CLINICAL_3D:
                total += result.total_score or 0.0
            else:
                total += sum(item.score or 0.0 for item in result.items)
        return {"total_score": total, "max_total_score": maximum}, settled
