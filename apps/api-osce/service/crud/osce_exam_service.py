from datetime import datetime, timezone
import re
import uuid

from fastapi import HTTPException
from beanie.odm.utils.encoder import Encoder
from pymongo.errors import DuplicateKeyError

from helpers.helper_osce_exam import OsceExamHelper
from models.enums import RecordStatus
from models.osce_exam import OsceExam, ExamDefinition
from service.exam.exam_allocator import ExamAllocator


class OsceExamService:
    @staticmethod
    def normalize_video_times(definition):
        result = ExamDefinition.model_validate(definition.model_dump())
        for position in result.positions:
            if position.station_type == "VIDEO_CHECKPOINT":
                position.time_limit_override = None
        return result

    def __init__(self):
        self.helper = OsceExamHelper()
        self.allocator = ExamAllocator()
        self._preview_runtime = None

    @staticmethod
    def conflict():
        raise HTTPException(status_code=409, detail={"code": "EXAM_CONFLICT", "message_vi": "Đề đã thay đổi ở lượt sửa khác. Giữ bản đang nhập và tải lại bản máy chủ trước khi tiếp tục."})

    async def get(self, exam_id):
        exam = await self.helper.get_by_id(exam_id)
        if not exam or exam.status == RecordStatus.DELETED:
            raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message_vi": "Không tìm thấy đề OSCE."})
        return exam

    async def _view(self, exam, *, cache=None, include_availability=True):
        view = exam.model_dump(mode="json", by_alias=True)
        view["id"] = str(exam.id)
        view["availability"] = (await self.allocator.analyze(exam.published, prefix="published", cache=cache)).public() if exam.published and include_availability else None
        return view

    async def create(self, payload, user_id):
        exam = OsceExam(code=payload.code or f"OSCE-{uuid.uuid4().hex[:12].upper()}", draft=self.normalize_video_times(payload.draft), created_by=user_id)
        try:
            await self.helper.create(exam)
        except DuplicateKeyError as error:
            raise HTTPException(status_code=409, detail={"code": "EXAM_CODE_EXISTS", "message_vi": "Mã đề đã được sử dụng, kể cả đề đã xóa."}) from error
        return await self._view(exam)

    async def list(self, specialty_code=None, status=None, q="", page=1, page_size=20):
        query = {"status": status or {"$ne": RecordStatus.DELETED}}
        if specialty_code:
            query["$or"] = [{"draft.specialty_code": specialty_code}, {"published.specialty_code": specialty_code}]
        if q.strip():
            text = {"$regex": re.escape(q.strip()), "$options": "i"}
            query = {"$and": [query, {"$or": [{"code": text}, {"draft.title": text}, {"published.title": text}]}]}
        result = await self.helper.get_list_page(query, page, page_size, sort=[("updated_at", -1), ("_id", -1)])
        # Listing metadata must not load the full station/asset catalogue.
        # Publishing, activation, previews and starting an exam still validate.
        items = [await self._view(exam, include_availability=False) for exam in result["data"]]
        return {"items": items, "total": result["total_records"], "page": page, "page_size": page_size}

    async def _version(self, exam_id, expected):
        exam = await self.get(exam_id)
        if exam.edit_version != expected:
            self.conflict()
        return exam

    async def _save(self, exam, version, changes, *, publish=False):
        updated = await self.helper.compare_and_set(exam.id, version, changes, publish=publish)
        if updated is None:
            self.conflict()
        return await self._view(updated)

    async def update(self, exam_id, payload):
        exam = await self._version(exam_id, payload.expected_edit_version)
        return await self._save(exam, payload.expected_edit_version, {"draft": Encoder(to_db=True).encode(self.normalize_video_times(payload.draft).model_dump())})

    async def validate(self, exam_id, version):
        exam = await self._version(exam_id, version)
        analysis = await self.allocator.analyze(exam.draft)
        # Do not show a successful validation of a draft that changed mid-read.
        await self._version(exam_id, version)
        return {**analysis.public(), "edit_version": version}

    @staticmethod
    def require_valid(analysis):
        if not analysis.valid:
            raise HTTPException(status_code=422, detail={"code": "EXAM_INVALID", "message_vi": "Đề chưa đủ điều kiện phát hành hoặc kích hoạt.", "issues": analysis.issues})

    async def publish(self, exam_id, version):
        exam = await self._version(exam_id, version)
        analysis = await self.allocator.analyze(exam.draft)
        self.require_valid(analysis)
        return await self._save(exam, version, {"published": Encoder(to_db=True).encode(exam.draft.model_dump()),
            "published_at": datetime.now(timezone.utc), "status": RecordStatus.ACTIVE}, publish=True)

    async def status(self, exam_id, payload):
        exam = await self._version(exam_id, payload.expected_edit_version)
        if payload.status == "ACTIVE":
            if exam.published is None:
                raise HTTPException(status_code=422, detail={"code": "EXAM_INVALID", "message_vi": "Đề chưa có bản phát hành."})
            self.require_valid(await self.allocator.analyze(exam.published, prefix="published"))
        return await self._save(exam, payload.expected_edit_version, {"status": payload.status})

    async def delete(self, exam_id, version):
        exam = await self._version(exam_id, version)
        return await self._save(exam, version, {"status": RecordStatus.DELETED})

    async def preview(self, exam_id, payload, user):
        exam = await self._version(exam_id, payload.expected_edit_version) if payload.source == "DRAFT" else await self.get(exam_id)
        if self._preview_runtime is None:
            from service.exam.session_service import SessionService
            self._preview_runtime = SessionService()
        return await self._preview_runtime.start_preview(user, exam, payload.source, payload.expected_edit_version)
