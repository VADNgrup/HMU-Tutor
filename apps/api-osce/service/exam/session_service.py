import asyncio
import logging
import os
from uuid import uuid4
from datetime import datetime, timedelta
from typing import Any, Dict, Optional

from beanie import PydanticObjectId
from beanie.odm.utils.encoder import Encoder
from fastapi import HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError, DocumentTooLarge
from pydantic import ValidationError

from helpers import ResultHelper, SessionHelper, StationAttemptHelper, StationBankHelper
from models.enums import AttemptStatus, SessionStatus, StationType
from models.result import BaseResult
from models.session import Session, ExamSessionSnapshot
from models.specialty import Specialty
from models.osce_exam import OsceExam
from models.station_attempt import StationAttempt
from service.exam.evaluation_service import EvaluationService
from service.exam.interview_station_handler import InterviewStationHandler
from service.exam.station_type_handler import StationTypeHandler
from service.exam.theory_station_handler import TheoryStationHandler
from service.exam.video_checkpoint_station_handler import VideoCheckpointStationHandler
from service.exam.video_checkpoint_progress import VideoCheckpointProgress
from service.simulation_3d.clinical_3d_handler import Clinical3DStationHandler
from service.exam.exam_allocator import ExamAllocator
from service.exam.station_snapshot import StationSnapshotService, SourceChanged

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
        self.allocator = ExamAllocator()
        self.snapshots = StationSnapshotService()
        self.video_progress = VideoCheckpointProgress()

        self.handlers: Dict[StationType, StationTypeHandler] = {
            StationType.THEORY: TheoryStationHandler(),
            StationType.PATIENT_INTERVIEW: InterviewStationHandler(),
            StationType.VIDEO_CHECKPOINT: VideoCheckpointStationHandler(),
            StationType.CLINICAL_3D: Clinical3DStationHandler(),
        }

    @staticmethod
    def _error(code, message, status=409):
        raise HTTPException(status_code=status, detail={"code": code, "message_vi": message})

    async def _open_session(self, user_id):
        return await Session.find_one({"user_id": user_id, "purpose": {"$ne": "PREVIEW"},
            "initialization_state": {"$ne": "FAILED"}, "status": {"$in": ["CREATED", "IN_PROGRESS", "FINALIZING"]}},
            sort=[("started_at", -1), ("_id", -1)])

    async def _release_closed_claims(self, user_id):
        # A stale claim is not an open exam. Match the persisted terminal state
        # in the same update, so a concurrent live session cannot lose its lock.
        return await Session.get_motor_collection().update_many({
            "user_id": user_id, "active_user_id": user_id,
            "$or": [{"status": {"$in": ["COMPLETED", "CANCELLED"]}},
                    {"status": "CREATED", "initialization_state": "FAILED"}],
        }, {"$set": {"active_user_id": None}})

    @staticmethod
    def public_session(session):
        view = {key: getattr(session, key) for key in ("user_id", "status", "started_at", "finished_at", "max_total_score", "purpose", "initialization_state", "created_at")}
        view.update(id=str(session.id), _id=str(session.id), total_score=session.total_score if session.status == SessionStatus.COMPLETED else None)
        view["exam"] = ({"title": session.exam_snapshot.title, "instruction": getattr(session.exam_snapshot, "instruction", "") or "", "revision": session.exam_revision, "specialty_code": session.specialty_code, "source": session.exam_snapshot.source} if session.exam_snapshot else None)
        return view

    async def entry(self, user):
        current = await self._open_session(user.id)
        code = getattr(user, "specialty_code", None)
        specialty = await Specialty.find_one({"code": code}) if code else None
        reason = None
        if current:
            if current.initialization_state == "PREPARING": reason = "SESSION_PREPARING"
            elif current.status == SessionStatus.FINALIZING: reason = "SESSION_FINALIZING"
        elif not code: reason = "SPECIALTY_NOT_ASSIGNED"
        elif not specialty: reason = "SPECIALTY_NOT_FOUND"
        elif not await self.allocator.choose_published(code): reason = "NO_EXAM_AVAILABLE"
        return {"specialty": {"code": specialty.code, "name": specialty.name, "major_specialty": specialty.major_specialty} if specialty else None,
            "can_start": reason is None, "reason": reason,
            "current_session": {"session_id": str(current.id), "status": current.status, "initialization_state": current.initialization_state, "purpose": current.purpose} if current else None}

    async def start_response(self, session, resumed):
        return {"session_id": str(session.id), "status": session.status, "initialization_state": session.initialization_state,
            "resumed": resumed, "exam": self.public_session(session)["exam"], "purpose": session.purpose,
            "station_count": await self.attempt_helper.count({"session_id": session.id}) if session.initialization_state == "READY" else 0}

    async def start_exam_session(self, user):
        current = await self._open_session(user.id)
        if current:
            if current.initialization_state == "PREPARING" and current.allocation_lease_until and current.allocation_lease_until <= datetime.utcnow():
                await self.recover_preparation(current)
                current = await self._open_session(user.id)
            if current: return await self.start_response(current, True)
        code = getattr(user, "specialty_code", None)
        if not code: self._error("SPECIALTY_NOT_ASSIGNED", "Tài khoản chưa được gán chuyên ngành.")
        specialty = await Specialty.find_one({"code": code})
        if not specialty: self._error("SPECIALTY_NOT_FOUND", "Chuyên ngành tài khoản không còn trong danh mục.")
        selected = await self.allocator.choose_published(code)
        if not selected: self._error("NO_EXAM_AVAILABLE", "Chưa có đề đủ nguồn cho chuyên ngành của bạn.")
        token, now = uuid4().hex, datetime.utcnow()
        session = Session(user_id=user.id, active_user_id=user.id, initialization_state="PREPARING",
            allocation_token=token, allocation_lease_until=now + timedelta(seconds=120), created_at=now, total_score=0)
        for _ in range(3):
            try:
                await session.insert()
                break
            except DuplicateKeyError:
                current = await self._open_session(user.id)
                if current: return await self.start_response(current, True)
                await self._release_closed_claims(user.id)
        else:
            # Another request may have acquired the claim after our last read.
            current = await self._open_session(user.id)
            if current: return await self.start_response(current, True)
            logger.warning("Could not acquire OSCE session claim for user %s", user.id)
            self._error("SESSION_PREPARATION_FAILED", "Chưa thể mở lượt thi. Hãy kiểm tra lại trạng thái và thử lại.", 503)
        return await self._prepare_exam_session(session, specialty, selected)

    async def start_preview(self, user, exam, source, expected_version=None):
        definition = exam.draft if source == "DRAFT" else exam.published
        if definition is None:
            self._error("EXAM_INVALID", "Đề chưa có bản phát hành.", 422)
        analysis = await self.allocator.analyze(definition, prefix="draft" if source == "DRAFT" else "published")
        if not analysis.valid:
            raise HTTPException(status_code=422, detail={"code": "EXAM_INVALID", "message_vi": "Đề chưa đủ nguồn để chạy thử.", "issues": analysis.issues})
        specialty = await Specialty.find_one({"code": definition.specialty_code})
        candidate = exam.model_copy(deep=True)
        candidate.published = definition.model_copy(deep=True)
        now = datetime.utcnow()
        session = await Session(user_id=user.id, purpose="PREVIEW", initialization_state="PREPARING",
            allocation_token=uuid4().hex, allocation_lease_until=now + timedelta(seconds=120), created_at=now, total_score=0).insert()
        return await self._prepare_exam_session(session, specialty, (candidate, analysis), preview=(source, expected_version))

    async def _prepare_exam_session(self, session, specialty, selected, *, preview=None):
        token, code = session.allocation_token, specialty.code
        bound = selected
        try:
            # A source edit may invalidate a candidate between allocation and capture.
            for _ in range(3):
                candidate = selected or ((bound[0], await self.allocator.analyze(bound[0].published)) if preview else await self.allocator.choose_published(code))
                selected = None
                if not candidate: break
                exam, allocation = candidate
                if not allocation.valid: break
                try:
                    attempts = []
                    for row in allocation.assignment:
                        snapshot, maximum = await self.snapshots.capture(row["station_type"], PydanticObjectId(row["station_id"]), code, row["time_limit"])
                        attempts.append(StationAttempt(session_id=session.id, station_id=snapshot.source_station_id, station_type=snapshot.station_type,
                            index=row["index"], time_limit=row["time_limit"], timer_started=False, exam_position_id=row["position_id"],
                            content_snapshot=snapshot, max_score_snapshot=maximum, allocation_token=token))
                    if not await self._sources_unchanged(exam, attempts, preview=preview): raise SourceChanged()
                    current = await Session.get(session.id)
                    if current.initialization_state != "PREPARING" or current.allocation_token != token or current.allocation_lease_until <= datetime.utcnow():
                        raise RuntimeError("Preparation claim expired")
                    exam_snapshot = ExamSessionSnapshot(code=exam.code, title=exam.published.title, instruction=exam.published.instruction,
                        specialty_code=code, specialty_name=specialty.name, major_specialty=specialty.major_specialty,
                        exam_revision=exam.published_revision, positions=exam.published.positions, captured_at=datetime.utcnow(),
                        source=preview[0] if preview else "PUBLISHED", edit_version=preview[1] if preview and preview[0] == "DRAFT" else None)
                    prepared = {"exam_id": exam.id, "exam_revision": exam.published_revision, "specialty_code": code,
                        "exam_snapshot": Encoder(to_db=True).encode(exam_snapshot), "max_total_score": sum(a.max_score_snapshot for a in attempts)}
                    changed = await Session.get_motor_collection().update_one({"_id": session.id, "initialization_state": "PREPARING",
                        "allocation_token": token, "allocation_lease_until": {"$gt": datetime.utcnow()}}, {"$set": prepared})
                    if changed.matched_count != 1: raise RuntimeError("Preparation claim lost")
                    await self.attempt_helper.create_many(attempts)
                    if not await self._sources_unchanged(exam, attempts, preview=preview):
                        # Once attempts exist, fail this claim before cleanup. A fenced
                        # initializer must never delete attempts recovered to READY.
                        await self._fail_preparation(session.id, token)
                        self._error("NO_EXAM_AVAILABLE", "Nguồn đề vừa thay đổi trong lúc chuẩn bị. Hãy thử lại.")
                    fields = {"initialization_state": "READY", "allocation_lease_until": None}
                    row = await Session.get_motor_collection().find_one_and_update({"_id": session.id, "initialization_state": "PREPARING",
                        "allocation_token": token, "allocation_lease_until": {"$gt": datetime.utcnow()}, "status": "CREATED"}, {"$set": fields}, return_document=ReturnDocument.AFTER)
                    if not row: raise RuntimeError("Preparation claim lost")
                    return await self.start_response(Session.model_validate(row), False)
                except (SourceChanged, ValidationError):
                    continue
            await self._fail_preparation(session.id, token)
            self._error("NO_EXAM_AVAILABLE", "Nguồn đề vừa thay đổi hoặc chưa đủ. Hãy thử lại sau.")
        except HTTPException:
            raise
        except DocumentTooLarge:
            await self._fail_preparation(session.id, token)
            self._error("EXAM_CONTENT_TOO_LARGE", "Nội dung đề vượt giới hạn lưu trữ. Vui lòng báo quản trị viên điều chỉnh đề.", 413)
        except Exception:
            logger.exception("Failed to initialize session %s", session.id)
            await self._fail_preparation(session.id, token)
            current = await Session.get(session.id)
            if current and current.initialization_state != "FAILED" and current.status in (SessionStatus.CREATED, SessionStatus.IN_PROGRESS):
                return await self.start_response(current, True)
            self._error("SESSION_PREPARATION_FAILED", "Chưa chuẩn bị được lượt thi. Hãy thử lại.", 503)

    async def _sources_unchanged(self, exam, attempts, *, preview=None):
        latest = await OsceExam.get(exam.id)
        if not latest or latest.status == "DELETED": return False
        if preview and preview[0] == "DRAFT":
            if latest.edit_version != preview[1] or latest.draft != exam.published: return False
        elif latest.published_revision != exam.published_revision or latest.published != exam.published:
            return False
        if not preview and latest.status != "ACTIVE": return False
        return all([await self.snapshots.unchanged(a) for a in attempts])

    async def _fail_preparation(self, session_id, token):
        failed = await Session.get_motor_collection().update_one({"_id": session_id, "initialization_state": "PREPARING", "allocation_token": token},
            {"$set": {"initialization_state": "FAILED", "active_user_id": None, "allocation_lease_until": None}})
        if failed.modified_count:
            await StationAttempt.find({"session_id": session_id, "allocation_token": token, "status": "NOT_STARTED"}).delete()

    async def recover_preparation(self, session):
        # Fence the expired writer before inspecting partially inserted attempts.
        token = uuid4().hex
        row = await Session.get_motor_collection().find_one_and_update({"_id": session.id, "initialization_state": "PREPARING",
            "allocation_token": session.allocation_token, "allocation_lease_until": {"$lte": datetime.utcnow()}},
            {"$set": {"allocation_token": token, "allocation_lease_until": datetime.utcnow() + timedelta(seconds=120)}}, return_document=ReturnDocument.AFTER)
        if not row: return
        current = Session.model_validate(row)
        try:
            # Transfer the prepared records with the lease. The expired writer's
            # old token can no longer remove records owned by this recovery.
            await StationAttempt.find({"session_id": session.id, "status": "NOT_STARTED"}).update({"$set": {"allocation_token": token}})
            attempts = await self.attempt_helper.list_by_session(session.id)
            exam = await OsceExam.get(current.exam_id) if current.exam_id else None
            expected = current.exam_snapshot.positions if current.exam_snapshot else []
            complete = bool(expected) and len(attempts) == len(expected) and all(a.status == AttemptStatus.NOT_STARTED and a.allocation_token == token and a.content_snapshot and a.index == i + 1 and a.exam_position_id == expected[i].id for i, a in enumerate(attempts))
            preview = (current.exam_snapshot.source, current.exam_snapshot.edit_version) if current.purpose == "PREVIEW" and current.exam_snapshot else None
            if preview and exam and preview[0] == "DRAFT":
                exam = exam.model_copy(deep=True)
                exam.published = exam.draft.model_copy(deep=True)
            if complete and exam and exam.published_revision == current.exam_revision and await self._sources_unchanged(exam, attempts, preview=preview):
                await Session.find_one({"_id": session.id, "allocation_token": token, "initialization_state": "PREPARING"}).update({"$set": {"initialization_state": "READY", "allocation_lease_until": None}})
            else: await self._fail_preparation(session.id, token)
        except Exception:
            await self._fail_preparation(session.id, token)
            logger.exception("Failed to recover preparation %s", session.id)

    def _handler_for(self, station_type: StationType) -> StationTypeHandler:
        handler = self.handlers.get(station_type)
        if not handler:
            raise HTTPException(status_code=501, detail=f"Station type {station_type} is not supported yet")
        return handler

    @staticmethod
    def _deadline_of(attempt: StationAttempt) -> Optional[datetime]:
        if (attempt.station_type == StationType.CLINICAL_3D or attempt.video_progress is not None) and not attempt.timer_started:
            return None
        if not attempt.started_at:
            return None
        return attempt.started_at + timedelta(seconds=attempt.time_limit)

    def _is_overdue(self, attempt: StationAttempt) -> bool:
        if (attempt.station_type == StationType.CLINICAL_3D or attempt.video_progress is not None) and not attempt.timer_started:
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
            if station_type != StationType.VIDEO_CHECKPOINT and osce_time_limit and isinstance(osce_time_limit, (int, float)) and osce_time_limit > 0:
                snapshot["time_limit"] = int(osce_time_limit)
            attempts.append(StationAttempt(
                session_id=session.id, station_id=s.id, station_type=station_type, index=index,
                status=AttemptStatus.NOT_STARTED, **snapshot,
            ))
        await self.attempt_helper.create_many(attempts)

        return session

    async def get_session(self, session_id: PydanticObjectId, owner_id: Optional[PydanticObjectId] = None) -> Dict[str, Any]:
        return self.public_session(await self._get_session_or_404(session_id, owner_id, require_ready=False))

    @staticmethod
    def _practice_duration(attempts):
        """Timed work only; session.finished_at includes waiting for grading."""
        if not attempts:
            return None
        seconds = 0.0
        for attempt in attempts:
            if attempt.get("status") == "SKIPPED":
                continue
            start, end = attempt.get("started_at"), attempt.get("finished_at")
            # Legacy attempts may use scheduled starts or finish after grading.
            if not attempt.get("snapshot_version") or not isinstance(start, datetime) or not isinstance(end, datetime):
                return None
            elapsed = (end - start).total_seconds()
            limit = attempt.get("time_limit")
            if elapsed < 0 or not isinstance(limit, (int, float)) or limit <= 0:
                return None
            seconds += min(elapsed, limit)
        return int(seconds)

    async def list_sessions(self, user_id: PydanticObjectId, page: int = 1, page_size: int = 20, status: Optional[SessionStatus] = None) -> Dict[str, Any]:
        result = await self.session_helper.list_by_user(user_id, page=page, page_size=page_size, status=status)
        sessions = result["data"]
        summaries = {}
        if sessions:
            rows = await StationAttempt.get_motor_collection().aggregate([
                {"$match": {"session_id": {"$in": [session.id for session in sessions]}}},
                {"$group": {"_id": "$session_id", "station_count": {"$sum": 1}, "station_types": {"$addToSet": "$station_type"},
                    "timings": {"$push": {"status": "$status", "started_at": {"$ifNull": ["$started_at", None]},
                        "finished_at": {"$ifNull": ["$finished_at", None]}, "time_limit": "$time_limit",
                        "snapshot_version": {"$ifNull": ["$content_snapshot.version", None]}}}}},
            ]).to_list(length=None)
            summaries = {row["_id"]: row for row in rows}
        result["data"] = []
        for session in sessions:
            view = self.public_session(session)
            summary = summaries.get(session.id, {})
            view.update(station_count=summary.get("station_count", 0),
                        station_types=[kind.value for kind in StationType if kind.value in summary.get("station_types", [])],
                        duration_seconds=self._practice_duration(summary.get("timings", [])) if session.status == SessionStatus.COMPLETED else None)
            result["data"].append(view)
        return result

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
        if attempt.video_progress is not None:
            station = await self._handler_for(attempt.station_type).resolve_station(attempt)
            attempt, _ = await self.video_progress.change(attempt, station)
            if attempt.status != AttemptStatus.ACTIVE:
                return await self.current_station(session_id, owner_id)
        total = await self.attempt_helper.count({"session_id": session_id})

        return {
            "status": session.status,
            "session_status": session.status,
            "exam": self.public_session(session)["exam"], "purpose": session.purpose,
            "attempt_id": str(attempt.id),
            "station_type": attempt.station_type,
            "index": attempt.index,
            "total": total,
            "timer_started": attempt.timer_started,
            "deadline_at": self._deadline_of(attempt),
            "station": exam_view,
            "draft_answers": self._draft_answers(attempt),
            **(self.video_progress.view(attempt) if attempt.video_progress is not None else {}),
        }

    async def video_checkpoint(self, session_id, attempt_id, checkpoint_id, owner_id=None, *, action="open", answer_text=""):
        session = await self._get_session_or_404(session_id, owner_id)
        if session.status not in (SessionStatus.CREATED, SessionStatus.IN_PROGRESS):
            self._error("VIDEO_ATTEMPT_CLOSED", "Phiên thi đã kết thúc.")
        attempt = await self.attempt_helper.get_by_id(attempt_id)
        if not attempt or attempt.session_id != session_id or attempt.station_type != StationType.VIDEO_CHECKPOINT:
            raise HTTPException(status_code=404, detail="Không tìm thấy trạm video trong phiên thi.")
        station = await self._handler_for(attempt.station_type).resolve_station(attempt)
        updated, _ = await self.video_progress.change(attempt, station, action, checkpoint_id=checkpoint_id, answer_text=answer_text)
        return self.video_progress.view(updated)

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

        if self._is_overdue(attempt):
            await self._grade_and_close(attempt, {})
            raise HTTPException(status_code=409, detail="Trạm đã hết thời gian.")

        if not attempt.timer_started or not attempt.started_at:
            now = datetime.utcnow()
            await StationAttempt.find_one({"_id": attempt.id, "status": "ACTIVE", "$or": [{"timer_started": False}, {"started_at": None}]}).update({"$set": {"timer_started": True, "started_at": now}})
            attempt = await self.attempt_helper.get_by_id(attempt.id)
            if attempt.status != AttemptStatus.ACTIVE:
                raise HTTPException(status_code=409, detail="Trạm đã được đóng.")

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

        if session.exam_snapshot:
            closing = await Session.get_motor_collection().update_one({"_id": session_id, "status": {"$in": ["CREATED", "IN_PROGRESS"]}}, {"$set": {"status": "FINALIZING"}})
            if closing.modified_count:
                current = await self.attempt_helper.get_active(session_id)
                if current: await self._grade_and_close(current, {})
                await StationAttempt.find({"session_id": session_id, "status": {"$in": ["NOT_STARTED", "ACTIVE"]}}).update({"$set": {"status": "SKIPPED", "finished_at": datetime.utcnow()}})
            return await self._finalize(session_id, sync_eval=sync_eval)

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
        session = await self._get_session_or_404(session_id, owner_id, require_ready=False)
        if session.status in (SessionStatus.FINALIZING, SessionStatus.COMPLETED, SessionStatus.CANCELLED):
            return {
                "status": session.status,
                "session_status": session.status,
                "session_id": str(session_id),
                "message": "Session already closed",
            }

        now = datetime.utcnow()
        fields = {"status": SessionStatus.CANCELLED, "finished_at": now, "total_score": 0.0, "active_user_id": None, "allocation_lease_until": None}
        if session.initialization_state == "PREPARING": fields["initialization_state"] = "FAILED"
        changed = await Session.get_motor_collection().update_one({"_id": session_id, "status": {"$in": ["CREATED", "IN_PROGRESS"]}}, {"$set": fields})
        if not changed.modified_count:
            latest = await self.session_helper.get_by_id(session_id)
            return {"status": latest.status, "session_status": latest.status, "session_id": str(session_id), "message": "Session already closed"}
        session.status = SessionStatus.CANCELLED
        session.finished_at = now
        session.total_score = 0.0
        if session.initialization_state == "PREPARING":
            await StationAttempt.find({"session_id": session_id, "allocation_token": session.allocation_token, "status": "NOT_STARTED"}).delete()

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
        station = await handler.resolve_station(attempt)
        if not station:
            raise HTTPException(status_code=404, detail="Station content not found")

        if attempt.video_progress is not None:
            updated, _ = await self.video_progress.change(attempt, station, "draft", payload=payload)
            return {"saved": True, **self.video_progress.view(updated)}
        if attempt.content_snapshot:
            self._validate_answers(station, payload)
            # A late autosave cannot mutate a submitted result.
            changed = await StationAttempt.find_one({"_id": attempt.id, "status": "ACTIVE"}).update({"$set": {"draft_payload": self._merge_payload(attempt.draft_payload, payload)}})
            if not changed.matched_count: raise HTTPException(status_code=409, detail="Trạm đã được nộp.")
        else:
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
            station = await handler.resolve_station(attempt)
            view = await handler.to_result_view(attempt, station, result)
            if session.exam_snapshot:
                data = view.model_dump(mode="json") if hasattr(view, "model_dump") else dict(view)
                score = 0.0 if attempt.status == AttemptStatus.SKIPPED else handler.result_score(result) if result else 0.0
                data.update(score=score, max_score=attempt.max_score_snapshot, attempt_status=attempt.status)
                if attempt.status == AttemptStatus.SKIPPED:
                    if "awarded_score" in data: data["awarded_score"] = 0.0
                    if "total_score" in data: data["total_score"] = 0.0
                views.append(data)
            else: views.append(view)
        if session.exam_snapshot:
            totals, settled = await self.session_helper.snapshot_totals(session.id)
            if not settled: raise HTTPException(status_code=409, detail="Kết quả đang được đối soát.")
            return {"session_id": str(session.id), "exam": self.public_session(session)["exam"], "purpose": session.purpose,
                **totals, "percentage": 100 * totals["total_score"] / totals["max_total_score"] if totals["max_total_score"] else 0.0, "stations": views}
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
                "exam": self.public_session(session)["exam"], "purpose": session.purpose,
                "attempt_id": str(next_attempt.id),
                "station_type": next_attempt.station_type,
                "index": next_attempt.index,
                "total": total,
                "timer_started": next_attempt.timer_started,
                "deadline_at": self._deadline_of(next_attempt),
                "station": exam_view,
                "draft_answers": self._draft_answers(next_attempt),
                **(self.video_progress.view(next_attempt) if next_attempt.video_progress is not None else {}),
            }
            if timed_out:
                result["note"] = "Previous station timed out and was auto-submitted"
            return result

        return await self._finalize(session_id, sync_eval=sync_eval)

    async def _resolve_current(self, session: Session) -> Optional[StationAttempt]:
        if session.exam_snapshot:
            latest = await Session.get(session.id)
            if latest.status in (SessionStatus.FINALIZING, SessionStatus.COMPLETED, SessionStatus.CANCELLED): return None
        if session.status == SessionStatus.CREATED:
            await self._enter_session(session)

        attempts = await self.attempt_helper.list_by_session(session.id)
        for attempt in attempts:
            if attempt.status in _TERMINAL_ATTEMPT_STATUSES:
                continue
            if attempt.status == AttemptStatus.NOT_STARTED:
                attempt = await self._activate_by_index(session.id, attempt.index)
            if attempt.status != AttemptStatus.ACTIVE:
                continue
            if self._is_overdue(attempt):
                await self._grade_and_close(attempt, {})
                continue
            return attempt
        return None

    async def _enter_session(self, session: Session) -> None:
        now = datetime.utcnow()
        if session.exam_snapshot:
            await Session.find_one({"_id": session.id, "status": "CREATED", "initialization_state": "READY"}).update({"$set": {"status": "IN_PROGRESS", "started_at": now}})
            session.status = SessionStatus.IN_PROGRESS
            session.started_at = now
            return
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
        station = await handler.resolve_station(attempt)
        if not station:
            raise HTTPException(status_code=404, detail="Station content not found")

        if attempt.video_progress is not None:
            attempt, claimed = await self.video_progress.change(attempt, station, "final", payload=payload)
            if not claimed:
                return await self.result_helper.get_by_attempt(attempt.id)
            submission = attempt.submitted_payload
            try:
                result = await handler.grade_submission(attempt, station, submission)
            except DuplicateKeyError:
                result = await self.result_helper.get_by_attempt(attempt.id)
            if result and handler.result_score(result) is not None:
                await self.attempt_helper.transition(attempt.id, AttemptStatus.PENDING_GRADING, AttemptStatus.COMPLETED)
            return result
        if attempt.content_snapshot:
            self._validate_answers(station, payload)
            submission = self._merge_payload(attempt.draft_payload, payload)
            claimed = await self.attempt_helper.transition(attempt.id, AttemptStatus.ACTIVE, AttemptStatus.PENDING_GRADING,
                {"finished_at": datetime.utcnow(), "submitted_payload": submission})
            if not claimed:
                return await self.result_helper.get_by_attempt(attempt.id)
            # Persisted submission lets the worker repair a crash before result creation.
            try:
                result = await handler.grade_submission(attempt, station, submission)
            except DuplicateKeyError:
                result = await self.result_helper.get_by_attempt(attempt.id)
            if result and handler.result_score(result) is not None:
                await self.attempt_helper.transition(attempt.id, AttemptStatus.PENDING_GRADING, AttemptStatus.COMPLETED)
            return result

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

    @staticmethod
    def _draft_answers(attempt):
        draft = attempt.draft_payload
        answers = draft.get("answers", draft)
        return {key: value for key, value in answers.items() if key != "telemetry" and isinstance(value, str)}

    @staticmethod
    def _merge_payload(saved, supplied):
        merged = {**saved, **supplied}
        if "answers" in saved or "answers" in supplied:
            merged["answers"] = {**saved.get("answers", {}), **supplied.get("answers", {})}
        return merged

    @staticmethod
    def _validate_answers(station, payload):
        questions = getattr(station, "theory_questions", getattr(station, "checkpoints", getattr(station, "reasoning_questions", [])))
        allowed = {str(q.id) for q in questions}
        answers = payload.get("answers", {key: value for key, value in payload.items() if key != "telemetry"})
        if not isinstance(answers, dict) or not set(answers) <= allowed:
            raise HTTPException(status_code=422, detail="Câu trả lời không thuộc trạm đang thi.")

    async def _activate_by_index(self, session_id: PydanticObjectId, index: int) -> StationAttempt:
        attempt = await self.attempt_helper.get_by_index(session_id, index)
        if not attempt:
            raise HTTPException(status_code=404, detail=f"Station attempt #{index} not found")

        if attempt.status == AttemptStatus.NOT_STARTED:
            if attempt.content_snapshot:
                session = await Session.get(session_id)
                if session.status != SessionStatus.IN_PROGRESS: return attempt
            now = datetime.utcnow()
            extra: Dict[str, Any] = {"activated_at": now}
            video_station = await self._handler_for(attempt.station_type).resolve_station(attempt) if attempt.station_type == StationType.VIDEO_CHECKPOINT else None
            timed_video = video_station is not None and self.video_progress.enabled(video_station)
            if timed_video:
                extra.update(video_progress=self.video_progress.initial())
            if attempt.station_type == StationType.CLINICAL_3D or timed_video:
                extra["timer_started"] = False
                extra["started_at"] = None
                attempt.timer_started = False
                attempt.started_at = None
            elif attempt.content_snapshot:
                extra.update(timer_started=True, started_at=now)
            try:
                await self.attempt_helper.transition(attempt.id, AttemptStatus.NOT_STARTED, AttemptStatus.ACTIVE, extra)
            except DuplicateKeyError:
                active = await self.attempt_helper.get_active(session_id)
                if active: return active
                raise
            attempt = await self.attempt_helper.get_by_id(attempt.id)
            if attempt.content_snapshot:
                session = await Session.get(session_id)
                if session.status != SessionStatus.IN_PROGRESS:
                    await self.attempt_helper.transition(attempt.id, AttemptStatus.ACTIVE, AttemptStatus.SKIPPED)
                    return await self.attempt_helper.get_by_id(attempt.id)

        handler = self._handler_for(attempt.station_type)
        station = await handler.resolve_station(attempt)
        if station:
            await handler.on_activate(attempt, station)

        return attempt

    async def _build_exam_view(self, attempt: StationAttempt):
        handler = self._handler_for(attempt.station_type)
        station = await handler.resolve_station(attempt)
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
        session = await self._get_session_or_404(session_id)
        if session.exam_snapshot:
            await Session.find_one({"_id": session_id, "status": {"$in": ["CREATED", "IN_PROGRESS"]}}).update({"$set": {"status": "FINALIZING"}})
            await self.evaluation_service._recompute_session_status(session_id)
            session = await self._get_session_or_404(session_id)
            if session.status == SessionStatus.FINALIZING:
                if sync_eval is True: await self._safe_evaluate(session_id)
                else: asyncio.create_task(self._safe_evaluate(session_id))
                session = await self._get_session_or_404(session_id)
            return {"status": session.status, "session_status": session.status, "session_id": str(session_id)}
        attempts = await self.attempt_helper.list_by_session(session_id)
        still_pending = any(a.status == AttemptStatus.PENDING_GRADING for a in attempts)

        if not still_pending:
            await self.session_helper.update(
                session_id, {"status": SessionStatus.COMPLETED, "finished_at": datetime.utcnow(), "active_user_id": None}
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
        self, session_id: PydanticObjectId, owner_id: Optional[PydanticObjectId] = None, *, require_ready=True
    ) -> Session:
        session = await self.session_helper.get_by_id(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        if owner_id is not None and session.user_id != owner_id:
            raise HTTPException(status_code=403, detail="Not your session")
        if require_ready and session.initialization_state != "READY":
            self._error("SESSION_PREPARING" if session.initialization_state == "PREPARING" else "SESSION_PREPARATION_FAILED",
                "Phiên chưa sẵn sàng để vào thi.", 409)
        return session
