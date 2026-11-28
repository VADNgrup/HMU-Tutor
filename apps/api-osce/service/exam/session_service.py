import asyncio
import logging
import os
from datetime import datetime, timedelta
from typing import Any, Dict, Optional

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import ResultHelper, SessionHelper, StationAttemptHelper, StationBankHelper
from models.enums import AttemptStatus, SessionStatus, StationType
from models.result import BaseResult
from models.session import Session
from models.station_attempt import StationAttempt
from service.exam.evaluation_service import EvaluationService
from service.exam.interview_station_handler import InterviewStationHandler
from service.exam.station_type_handler import StationTypeHandler
from service.exam.theory_station_handler import TheoryStationHandler
from service.exam.video_checkpoint_station_handler import VideoCheckpointStationHandler
from service.simulation_3d.clinical_3d_handler import Clinical3DStationHandler

logger = logging.getLogger(__name__)

_TERMINAL_ATTEMPT_STATUSES = (
    AttemptStatus.COMPLETED, AttemptStatus.PENDING_GRADING, AttemptStatus.SKIPPED,
)


class SessionService:
    def __init__(self):
        self.session_helper = SessionHelper()
        self.attempt_helper = StationAttemptHelper()
        self.bank_helper = StationBankHelper()
        self.result_helper = ResultHelper()
        self.evaluation_service = EvaluationService()

        self.handlers: Dict[StationType, StationTypeHandler] = {
            StationType.THEORY: TheoryStationHandler(),
            StationType.PATIENT_INTERVIEW: InterviewStationHandler(),
            StationType.VIDEO_CHECKPOINT: VideoCheckpointStationHandler(),
            StationType.CLINICAL_3D: Clinical3DStationHandler(),
        }

    def _handler_for(self, station_type: StationType) -> StationTypeHandler:
        handler = self.handlers.get(station_type)
        if not handler:
            raise HTTPException(status_code=501, detail=f"Station type {station_type} is not supported yet")
        return handler

    @staticmethod
    def _deadline_of(attempt: StationAttempt) -> Optional[datetime]:
        if attempt.station_type == StationType.CLINICAL_3D and not attempt.timer_started:
            return None
        if not attempt.started_at:
            return None
        return attempt.started_at + timedelta(seconds=attempt.time_limit)

    def _is_overdue(self, attempt: StationAttempt) -> bool:
        if attempt.station_type == StationType.CLINICAL_3D and not attempt.timer_started:
            if attempt.activated_at:
                load_deadline = attempt.activated_at + timedelta(seconds=120 + attempt.time_limit)
                return datetime.utcnow() >= load_deadline
            return False
        deadline = self._deadline_of(attempt)
        return deadline is not None and datetime.utcnow() >= deadline

    async def start_session(
        self, user_id: PydanticObjectId, specialty: str, subject: Optional[str],
        station_type: StationType, station_count: int,
    ) -> Session:
        bank_ids = await self.bank_helper.find_ids(specialty, subject, station_type)
        if not bank_ids:
            raise HTTPException(status_code=404, detail="No station bank matches this specialty/subject")

        handler = self._handler_for(station_type)
        stations = await handler.sample_stations(bank_ids, station_count)
        if len(stations) < station_count:
            raise HTTPException(
                status_code=409,
                detail=f"Only {len(stations)} ACTIVE station(s) available, need {station_count}",
            )

        session = await self.session_helper.create(
            Session(
                user_id=user_id,
                total_score=0.0,
                max_total_score=sum(handler.max_score(s) for s in stations),
                status=SessionStatus.CREATED,
            )
        )

        attempts = []
        # Kiểm tra cấu hình thời gian trạm từ web_setting nếu có
        osce_time_limit = None
        try:
            from core.database import get_database
            db_conn = get_database()
            if db_conn is not None:
                doc = await db_conn["web_setting"].find_one({"name": "osce-exam-config"})
                if doc and isinstance(doc.get("config"), dict):
                    osce_time_limit = doc["config"].get("station_time_limit_seconds")
        except Exception as e:
            logger.warning(f"Failed to fetch osce-exam-config: {e}")

        for index, s in enumerate(stations, start=1):
            snapshot = handler.attempt_snapshot(s)
            if osce_time_limit and isinstance(osce_time_limit, (int, float)) and osce_time_limit > 0:
                snapshot["time_limit"] = int(osce_time_limit)
            attempts.append(StationAttempt(
                session_id=session.id, station_id=s.id, station_type=station_type, index=index,
                status=AttemptStatus.NOT_STARTED, **snapshot,
            ))
        await self.attempt_helper.create_many(attempts)

        return session

    async def get_session(self, session_id: PydanticObjectId, owner_id: Optional[PydanticObjectId] = None) -> Session:
        return await self._get_session_or_404(session_id, owner_id)

    async def list_sessions(self, user_id: PydanticObjectId, page: int = 1, page_size: int = 20) -> Dict[str, Any]:
        return await self.session_helper.list_by_user(user_id, page=page, page_size=page_size)

    async def current_station(
        self, session_id: PydanticObjectId, owner_id: Optional[PydanticObjectId] = None
    ) -> Dict[str, Any]:
        session = await self._get_session_or_404(session_id, owner_id)

        if session.status in (SessionStatus.FINALIZING, SessionStatus.COMPLETED, SessionStatus.CANCELLED):
            return {
                "status": session.status,
                "session_status": session.status,
                "session_id": str(session_id),
            }

        attempt = await self._resolve_current(session)
        if not attempt:
            return await self._finalize(session_id)

        exam_view = await self._build_exam_view(attempt)
        total = await self.attempt_helper.count({"session_id": session_id})

        return {
            "status": session.status,
            "session_status": session.status,
            "attempt_id": str(attempt.id),
            "station_type": attempt.station_type,
            "index": attempt.index,
            "total": total,
            "timer_started": attempt.timer_started,
            "deadline_at": self._deadline_of(attempt),
            "station": exam_view,
        }

    async def start_station_timer(
        self,
        session_id: PydanticObjectId,
        attempt_id: Optional[PydanticObjectId] = None,
        owner_id: Optional[PydanticObjectId] = None,
    ) -> Dict[str, Any]:
        session = await self._get_session_or_404(session_id, owner_id)
        if session.status in (SessionStatus.FINALIZING, SessionStatus.COMPLETED, SessionStatus.CANCELLED):
            raise HTTPException(status_code=400, detail="Session already finished")

        attempt = (
            await self.attempt_helper.get_by_id(attempt_id)
            if attempt_id is not None
            else await self.attempt_helper.get_active(session_id)
        )
        if not attempt or attempt.session_id != session_id:
            raise HTTPException(status_code=404, detail="Station attempt not found in this session")
        if attempt.status != AttemptStatus.ACTIVE:
            raise HTTPException(status_code=400, detail="Station attempt is not active")

        if not attempt.timer_started or not attempt.started_at:
            now = datetime.utcnow()
            await self.attempt_helper.update(
                attempt.id,
                {"timer_started": True, "started_at": now},
            )
            attempt.timer_started = True
            attempt.started_at = now

        return {
            "attempt_id": str(attempt.id),
            "timer_started": True,
            "started_at": attempt.started_at,
            "deadline_at": self._deadline_of(attempt),
            "time_limit": attempt.time_limit,
        }

    async def submit_station(
        self, session_id: PydanticObjectId, attempt_id: PydanticObjectId, payload: Dict[str, Any],
        owner_id: Optional[PydanticObjectId] = None,
        sync_eval: Optional[bool] = None,
    ) -> Dict[str, Any]:
        session = await self._get_session_or_404(session_id, owner_id)
        if session.status in (SessionStatus.FINALIZING, SessionStatus.COMPLETED, SessionStatus.CANCELLED):
            return {"status": session.status, "session_status": session.status, "session_id": str(session.id), "message": "Session already submitted"}

        attempt = await self.attempt_helper.get_by_id(attempt_id)
        if not attempt or attempt.session_id != session_id:
            raise HTTPException(status_code=404, detail="Station attempt not found in this session")

        if attempt.status in (AttemptStatus.COMPLETED, AttemptStatus.PENDING_GRADING):
            return await self.current_station(session_id, owner_id)

        if attempt.status != AttemptStatus.ACTIVE:
            raise HTTPException(status_code=400, detail="Station attempt is not active")

        overdue = self._is_overdue(attempt)
        await self._grade_and_close(attempt, payload)
        return await self._advance_or_finalize(session_id, timed_out=overdue, sync_eval=sync_eval)

    async def finish_session(
        self, session_id: PydanticObjectId, owner_id: Optional[PydanticObjectId] = None,
        sync_eval: Optional[bool] = None,
    ) -> Dict[str, Any]:
        session = await self._get_session_or_404(session_id, owner_id)
        if session.status in (SessionStatus.FINALIZING, SessionStatus.COMPLETED, SessionStatus.CANCELLED):
            return {"status": session.status, "session_status": session.status, "session_id": str(session.id), "message": "Session already submitted"}

        current = await self._resolve_current(session)
        if current:
            await self._grade_and_close(current, {})

        remaining = await self.attempt_helper.list_by_session(session_id)
        for attempt in remaining:
            if attempt.status == AttemptStatus.NOT_STARTED:
                await self.attempt_helper.update(attempt.id, {"status": AttemptStatus.SKIPPED})

        return await self._finalize(session_id, sync_eval=sync_eval)

    async def cancel_session(
        self, session_id: PydanticObjectId, owner_id: Optional[PydanticObjectId] = None
    ) -> Dict[str, Any]:
        session = await self._get_session_or_404(session_id, owner_id)
        if session.status in (SessionStatus.FINALIZING, SessionStatus.COMPLETED, SessionStatus.CANCELLED):
            return {
                "status": session.status,
                "session_status": session.status,
                "session_id": str(session_id),
                "message": "Session already closed",
            }

        now = datetime.utcnow()
        await self.session_helper.update(
            session_id,
            {"status": SessionStatus.CANCELLED, "finished_at": now, "total_score": 0.0},
        )
        session.status = SessionStatus.CANCELLED
        session.finished_at = now
        session.total_score = 0.0

        attempts = await self.attempt_helper.list_by_session(session_id)
        for attempt in attempts:
            if attempt.status in (AttemptStatus.NOT_STARTED, AttemptStatus.ACTIVE, AttemptStatus.PENDING_GRADING):
                await self.attempt_helper.update(
                    attempt.id,
                    {"status": AttemptStatus.SKIPPED, "finished_at": now},
                )

        return {
            "status": SessionStatus.CANCELLED,
            "session_status": SessionStatus.CANCELLED,
            "session_id": str(session_id),
            "message": "Session cancelled",
        }

    abandon_session = cancel_session

    async def auto_save(
        self, session_id: PydanticObjectId, attempt_id: PydanticObjectId, payload: Dict[str, Any],
        owner_id: Optional[PydanticObjectId] = None,
    ) -> Dict[str, Any]:
        await self._get_session_or_404(session_id, owner_id)

        attempt = await self.attempt_helper.get_by_id(attempt_id)
        if not attempt or attempt.session_id != session_id:
            raise HTTPException(status_code=404, detail="Station attempt not found in this session")
        if attempt.status != AttemptStatus.ACTIVE:
            raise HTTPException(status_code=400, detail="Station attempt is not active")

        handler = self._handler_for(attempt.station_type)
        station = await handler.get_station(attempt.station_id)
        if not station:
            raise HTTPException(status_code=404, detail="Station content not found")

        await handler.save_draft(attempt, station, payload)
        return {"saved": True}

    async def get_results(
        self, session_id: PydanticObjectId, owner_id: Optional[PydanticObjectId] = None
    ) -> list:
        session = await self._get_session_or_404(session_id, owner_id)
        if session.status == SessionStatus.FINALIZING:
            raise HTTPException(status_code=409, detail="Session results are still being evaluated")
        if session.status != SessionStatus.COMPLETED:
            raise HTTPException(status_code=400, detail="Session is not finished yet")

        results = await self.result_helper.list_by_session(session_id)
        results_by_attempt = {r.attempt_id: r for r in results}
        attempts = await self.attempt_helper.list_by_session(session_id)

        views = []
        for attempt in attempts:
            result = results_by_attempt.get(attempt.id)
            handler = self._handler_for(attempt.station_type)
            station = await handler.get_station(attempt.station_id)
            views.append(await handler.to_result_view(attempt, station, result))
        return views

    async def _advance_or_finalize(
        self, session_id: PydanticObjectId, timed_out: bool, sync_eval: Optional[bool] = None
    ) -> Dict[str, Any]:
        session = await self._get_session_or_404(session_id)
        next_attempt = await self._resolve_current(session)
        if next_attempt:
            exam_view = await self._build_exam_view(next_attempt)
            total = await self.attempt_helper.count({"session_id": session_id})
            result = {
                "status": SessionStatus.IN_PROGRESS,
                "session_status": SessionStatus.IN_PROGRESS,
                "attempt_id": str(next_attempt.id),
                "station_type": next_attempt.station_type,
                "index": next_attempt.index,
                "total": total,
                "timer_started": next_attempt.timer_started,
                "deadline_at": self._deadline_of(next_attempt),
                "station": exam_view,
            }
            if timed_out:
                result["note"] = "Previous station timed out and was auto-submitted"
            return result

        return await self._finalize(session_id, sync_eval=sync_eval)

    async def _resolve_current(self, session: Session) -> Optional[StationAttempt]:
        if session.status == SessionStatus.CREATED:
            await self._enter_session(session)

        attempts = await self.attempt_helper.list_by_session(session.id)
        for attempt in attempts:
            if attempt.status in _TERMINAL_ATTEMPT_STATUSES:
                continue
            if attempt.status == AttemptStatus.NOT_STARTED:
                attempt = await self._activate_by_index(session.id, attempt.index)
            if self._is_overdue(attempt):
                await self._grade_and_close(attempt, {})
                continue
            return attempt
        return None

    async def _enter_session(self, session: Session) -> None:
        now = datetime.utcnow()
        cursor = now
        for attempt in await self.attempt_helper.list_by_session(session.id):
            if attempt.station_type == StationType.CLINICAL_3D:
                await self.attempt_helper.update(
                    attempt.id,
                    {"timer_started": False, "started_at": None, "activated_at": None},
                )
            else:
                await self.attempt_helper.update(
                    attempt.id,
                    {"timer_started": True, "started_at": cursor, "activated_at": cursor},
                )
                cursor += timedelta(seconds=attempt.time_limit)

        await self.session_helper.update(session.id, {"status": SessionStatus.IN_PROGRESS, "started_at": now})
        session.status = SessionStatus.IN_PROGRESS
        session.started_at = now

    async def _grade_and_close(self, attempt: StationAttempt, payload: Dict[str, Any]) -> BaseResult:
        handler = self._handler_for(attempt.station_type)
        station = await handler.get_station(attempt.station_id)
        if not station:
            raise HTTPException(status_code=404, detail="Station content not found")

        result = await handler.grade_submission(attempt, station, payload)
        score = handler.result_score(result)
        now = datetime.utcnow()
        to_status = AttemptStatus.COMPLETED if score is not None else AttemptStatus.PENDING_GRADING

        transitioned = await self.attempt_helper.transition(
            attempt.id, AttemptStatus.ACTIVE, to_status, {"finished_at": now}
        )
        if transitioned and score is not None:
            await self.session_helper.increment_score(attempt.session_id, score)

        return result

    async def _activate_by_index(self, session_id: PydanticObjectId, index: int) -> StationAttempt:
        attempt = await self.attempt_helper.get_by_index(session_id, index)
        if not attempt:
            raise HTTPException(status_code=404, detail=f"Station attempt #{index} not found")

        if attempt.status == AttemptStatus.NOT_STARTED:
            now = datetime.utcnow()
            extra: Dict[str, Any] = {"activated_at": now}
            if attempt.station_type == StationType.CLINICAL_3D:
                extra["timer_started"] = False
                extra["started_at"] = None
                attempt.timer_started = False
                attempt.started_at = None
            await self.attempt_helper.transition(attempt.id, AttemptStatus.NOT_STARTED, AttemptStatus.ACTIVE, extra)
            attempt.status = AttemptStatus.ACTIVE
            attempt.activated_at = now

        handler = self._handler_for(attempt.station_type)
        station = await handler.get_station(attempt.station_id)
        if station:
            await handler.on_activate(attempt, station)

        return attempt

    async def _build_exam_view(self, attempt: StationAttempt):
        handler = self._handler_for(attempt.station_type)
        station = await handler.get_station(attempt.station_id)
        if not station:
            raise HTTPException(status_code=404, detail="Station content not found")
        return await handler.to_exam_view(station)

    async def _safe_evaluate(self, session_id: PydanticObjectId) -> None:
        try:
            await self.evaluation_service.evaluate_session(session_id)
        except Exception:
            logger.exception("Auto-evaluate failed for session %s", session_id)

    async def _finalize(
        self, session_id: PydanticObjectId, sync_eval: Optional[bool] = None
    ) -> Dict[str, Any]:
        attempts = await self.attempt_helper.list_by_session(session_id)
        still_pending = any(a.status == AttemptStatus.PENDING_GRADING for a in attempts)

        if not still_pending:
            await self.session_helper.update(
                session_id, {"status": SessionStatus.COMPLETED, "finished_at": datetime.utcnow()}
            )
            return {
                "status": SessionStatus.COMPLETED,
                "session_status": SessionStatus.COMPLETED,
                "session_id": str(session_id),
                "message": "Exam completed",
            }

        await self.session_helper.update(
            session_id, {"status": SessionStatus.FINALIZING, "finished_at": datetime.utcnow()}
        )

        should_sync = sync_eval if sync_eval is not None else bool(os.environ.get("PYTEST_CURRENT_TEST"))
        if should_sync:
            await self._safe_evaluate(session_id)
            session = await self._get_session_or_404(session_id)
            return {
                "status": session.status,
                "session_status": session.status,
                "session_id": str(session_id),
                "message": "Exam completed" if session.status == SessionStatus.COMPLETED else "Waiting for evaluation",
            }

        asyncio.create_task(self._safe_evaluate(session_id))
        return {
            "status": SessionStatus.FINALIZING,
            "session_status": SessionStatus.FINALIZING,
            "session_id": str(session_id),
            "message": "Waiting for evaluation",
        }

    async def _get_session_or_404(
        self, session_id: PydanticObjectId, owner_id: Optional[PydanticObjectId] = None
    ) -> Session:
        session = await self.session_helper.get_by_id(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        if owner_id is not None and session.user_id != owner_id:
            raise HTTPException(status_code=403, detail="Not your session")
        return session
