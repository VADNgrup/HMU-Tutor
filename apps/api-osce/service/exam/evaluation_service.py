from datetime import datetime
from typing import Any, Dict, List, Tuple

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import ResultHelper, SessionHelper, StationAttemptHelper
from models.enums import AttemptStatus, SessionStatus, StationType
from schemas.evaluation import SessionGradingPayload
from service.exam.interview_station_handler import InterviewStationHandler
from service.exam.station_type_handler import StationTypeHandler
from service.exam.theory_station_handler import TheoryStationHandler
from service.exam.video_checkpoint_station_handler import VideoCheckpointStationHandler
from service.simulation_3d.clinical_3d_handler import Clinical3DStationHandler
from core.kafka import kafka_producer
from models.session import Session
from models.enums import ResultStatus
from pymongo.errors import DuplicateKeyError

class EvaluationService:
    def __init__(self):
        self.attempt_helper = StationAttemptHelper()
        self.result_helper = ResultHelper()
        self.session_helper = SessionHelper()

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

    async def _gather_payloads(self, session_id: PydanticObjectId, *, repair=False) -> List[Tuple[StationType, Any]]:
        attempts = await self.attempt_helper.list_by_session(session_id)
        results = await self.result_helper.list_by_session(session_id)
        results_by_attempt = {r.attempt_id: r for r in results}

        payloads = []
        for attempt in attempts:
            if attempt.status != AttemptStatus.PENDING_GRADING:
                continue
            result = results_by_attempt.get(attempt.id)
            handler = self._handler_for(attempt.station_type)
            station = await handler.resolve_station(attempt)
            if attempt.content_snapshot:
                if repair and not result and attempt.submitted_payload is not None:
                    try: result = await handler.grade_submission(attempt, station, attempt.submitted_payload)
                    except DuplicateKeyError: result = await self.result_helper.get_by_attempt(attempt.id)
                if result and result.status == ResultStatus.GRADED:
                    if repair:
                        await self.attempt_helper.transition(attempt.id, AttemptStatus.PENDING_GRADING, AttemptStatus.COMPLETED)
                    continue
            if not result:
                continue
            if not station:
                continue

            payload = await handler.build_grading_payload(attempt, station, result)
            payloads.append((attempt.station_type, payload))

        return payloads

    async def gather_session_payload(self, session_id: PydanticObjectId) -> SessionGradingPayload:
        payloads = await self._gather_payloads(session_id)
        return SessionGradingPayload(session_id=session_id, attempts=[p for _, p in payloads])

    async def evaluate_session(self, session_id: PydanticObjectId) -> None:
        session = await self.session_helper.get_by_id(session_id)
        if not session or session.status != SessionStatus.FINALIZING or session.initialization_state != "READY":
            return
        payloads = await self._gather_payloads(session_id, repair=True)

        grouped: Dict[StationType, List[Any]] = {}
        for station_type, payload in payloads:
            grouped.setdefault(station_type, []).append(payload)

        for station_type, type_payloads in grouped.items():
            handler = self._handler_for(station_type)
            graded = await handler.grade_batch(type_payloads)
            for attempt_grade in graded:
                score = await handler.apply_grade(attempt_grade)
                transitioned = await self.attempt_helper.transition(
                    attempt_grade.attempt_id, AttemptStatus.PENDING_GRADING, AttemptStatus.COMPLETED
                )
                if transitioned and not session.exam_snapshot:
                    await self.session_helper.increment_score(session_id, score)

        await self._recompute_session_status(session_id)

    async def _recompute_session_status(self, session_id: PydanticObjectId) -> None:
        session = await self.session_helper.get_by_id(session_id)
        if not session or session.status != SessionStatus.FINALIZING:
            return
        if session.exam_snapshot:
            totals, settled = await self.session_helper.snapshot_totals(session_id)
            fields = dict(totals)
            if settled: fields.update(status=SessionStatus.COMPLETED, finished_at=datetime.utcnow(), active_user_id=None)
            updated = await Session.get_motor_collection().update_one({"_id": session_id, "status": "FINALIZING"}, {"$set": fields})
            if settled and updated.modified_count and session.purpose != "PREVIEW":
                await kafka_producer.send_event("hmu.exam.osce.evaluated", {"session_id": str(session_id), "status": "COMPLETED"})
            return
        attempts = await self.attempt_helper.list_by_session(session_id)
        still_pending = any(a.status == AttemptStatus.PENDING_GRADING for a in attempts)
        if not still_pending:
            await self.session_helper.update(
                session_id, {"status": SessionStatus.COMPLETED, "finished_at": datetime.utcnow(), "active_user_id": None}
            )
            await kafka_producer.send_event(
                "hmu.exam.osce.evaluated",
                {
                    "session_id": str(session_id),
                    "status": "COMPLETED",
                },
            )
