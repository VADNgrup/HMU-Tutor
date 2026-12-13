import io
import os
import re
import math
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

from beanie import PydanticObjectId
from fastapi import HTTPException, status

from config.config import Settings
from core.minio_client import MinioClient
from models.clinical_3d_station import Clinical3DStation
from models.enums import AssetScope, MediaType, RecordStatus, StationType, StationRuntimeMode
from models.media_asset import MediaAsset
from models.specialty import Specialty
from models.theory_station import TheoryStation
from models.interview_station import InterviewStation
from models.video_checkpoint_station import VideoCheckpointStation
from models.patient_profile import PatientProfile
from models.rubric import Rubric


ALLOWED_LIBRARY_EXTENSIONS: Dict[str, Tuple[MediaType, str]] = {
    ".glb": (MediaType.MODEL_3D, "model/gltf-binary"),
    ".png": (MediaType.IMAGE, "image/png"),
    ".jpg": (MediaType.IMAGE, "image/jpeg"),
    ".jpeg": (MediaType.IMAGE, "image/jpeg"),
    ".webp": (MediaType.IMAGE, "image/webp"),
    ".svg": (MediaType.IMAGE, "image/svg+xml"),
    ".wav": (MediaType.AUDIO, "audio/wav"),
    ".mp3": (MediaType.AUDIO, "audio/mpeg"),
    ".ogg": (MediaType.AUDIO, "audio/ogg"),
}

ALLOWED_THUMBNAIL_EXTENSIONS: Dict[str, str] = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
}

MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024
MAX_MODEL_BYTES = 50 * 1024 * 1024
MAX_MEDIA_BYTES = 15 * 1024 * 1024
UNSAFE_SVG_PATTERN = re.compile(
    r"(<\s*script\b|<\s*foreignobject\b|javascript\s*:|\bon[a-z]+\s*=)",
    re.IGNORECASE,
)


def validate_upload_size(media_type: MediaType, size_bytes: int) -> None:
    limit = MAX_MODEL_BYTES if media_type == MediaType.MODEL_3D else MAX_MEDIA_BYTES
    if size_bytes > limit:
        limit_mb = limit // (1024 * 1024)
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Tệp tải lên vượt quá giới hạn tối đa {limit_mb} MB",
        )


def validate_safe_svg(raw_bytes: bytes) -> None:
    try:
        decoded = raw_bytes.decode("utf-8", errors="ignore")
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tệp hình ảnh không hợp lệ",
        )
    if UNSAFE_SVG_PATTERN.search(decoded):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tệp hình ảnh chứa nội dung không an toàn",
        )


def build_osce_minio_client() -> MinioClient:
    settings = Settings()
    return MinioClient(
        endpoint=settings.MINIO_ENDPOINT or "localhost:33041",
        public_url=settings.MINIO_PUBLIC_URL,
        region=settings.MINIO_REGION,
        access_key=settings.MINIO_ROOT_USER or "admin",
        secret_key=settings.MINIO_ROOT_PASSWORD or "httt@2026",
        bucket_name=settings.MINIO_BUCKET or "osce-media",
        secure=False,
    )


def sanitize_filename(filename: str) -> str:
    base = os.path.basename(filename or "asset.bin")
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "-", base).strip("-")
    return cleaned or "asset.bin"


def infer_media_type(filename: str) -> Tuple[MediaType, str]:
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in ALLOWED_LIBRARY_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Định dạng tệp chưa hỗ trợ. Vui lòng dùng .glb, .png, .jpg, .webp, .svg, .wav, .mp3 hoặc .ogg.",
        )
    return ALLOWED_LIBRARY_EXTENSIONS[ext]


def library_folder_for_media(media_type: MediaType) -> str:
    if media_type == MediaType.MODEL_3D:
        return "anatomy-3d"
    if media_type == MediaType.AUDIO:
        return "audio"
    return "images"


class StationLibraryService:
    STATION_MODELS = {
        StationType.THEORY: TheoryStation,
        StationType.PATIENT_INTERVIEW: InterviewStation,
        StationType.VIDEO_CHECKPOINT: VideoCheckpointStation,
        StationType.CLINICAL_3D: Clinical3DStation,
    }

    @staticmethod
    def _positive(value):
        return isinstance(value, (int, float)) and math.isfinite(value) and value > 0

    async def _station_catalog(self, *, specialty_code=None, station_ids=None, station_type=None, status_filter=None, q=""):
        specialties = {row.code: row for row in await Specialty.find_all().to_list()}
        entries = []
        for kind, model in self.STATION_MODELS.items():
            if station_type and station_type != kind:
                continue
            query = {"status": status_filter or {"$ne": RecordStatus.DELETED}}
            if station_ids is not None:
                query["_id"] = {"$in": station_ids}
            if specialty_code:
                query["specialty_code"] = specialty_code
            if q.strip():
                query["title"] = {"$regex": re.escape(q.strip()), "$options": "i"}
            entries.extend((kind, station) for station in await model.find(query).to_list())
        patient_ids = [st.patient_profile_id for kind, st in entries if kind == StationType.PATIENT_INTERVIEW]
        patients = {row.id: row for row in await PatientProfile.find({"_id": {"$in": patient_ids}}).to_list()} if patient_ids else {}
        interview_ids = [st.id for kind, st in entries if kind == StationType.PATIENT_INTERVIEW]
        rubrics = {}
        if interview_ids:
            for row in await Rubric.find({"station_id": {"$in": interview_ids}}).to_list():
                rubrics.setdefault(row.station_id, []).append(row)
        asset_ids = set()
        for kind, station in entries:
            asset_ids.update(self._asset_refs(kind, station, patients))
        assets = {row.id: row for row in await MediaAsset.find({"_id": {"$in": list(asset_ids)}}).to_list()} if asset_ids else {}
        return [self._catalog_item(kind, station, specialties, patients, rubrics, assets) for kind, station in entries]

    @staticmethod
    def _asset_refs(kind, station, patients):
        if kind == StationType.THEORY:
            return {q.media_asset_id for q in station.theory_questions if q.media_asset_id}
        if kind == StationType.VIDEO_CHECKPOINT:
            return {station.video_asset_id}
        if kind == StationType.PATIENT_INTERVIEW:
            patient = patients.get(station.patient_profile_id)
            return {patient.avt_id} if patient and patient.avt_id else set()
        refs = {station.model_asset_id, station.bundle_entry_asset_id}
        refs.update(station.referenced_library_asset_ids)
        refs.update(station.owned_asset_ids)
        refs.update(tool.model_asset_id for tool in station.tools if tool.model_asset_id)
        refs.update(s.feedback.audio_asset_id for s in station.sockets)
        if station.template_config:
            refs.update((station.template_config.visual_asset_id, station.template_config.audio_asset_id))
        return refs - {None}

    def _catalog_item(self, kind, station, specialties, patients, rubrics, assets):
        issues = []
        def issue(path, message):
            issues.append({"path": path, "message_vi": message})
        specialty = specialties.get(station.specialty_code)
        if not specialty:
            issue("specialty_code", "Trạm chưa được gán chuyên ngành hợp lệ.")
        if station.status != RecordStatus.ACTIVE:
            issue("status", "Trạm chưa được kích hoạt.")
        if not station.title.strip() or not self._positive(station.time_limit):
            issue("title", "Tên trạm hoặc thời lượng chưa hợp lệ.")
        refs = self._asset_refs(kind, station, patients)
        if refs - assets.keys():
            issue("assets", "Có tài nguyên tham chiếu không còn tồn tại.")
        preview = None
        preview_text = (getattr(station, "instruction", None) or "").strip()
        if kind == StationType.THEORY:
            questions = station.theory_questions
            maximum = sum(q.score for q in questions)
            summary = {"question_count": len(questions)}
            preview_text = next((q.question_content for q in questions if q.question_content.strip()), "")
            preview = next((q.media_asset_id for q in questions if q.media_asset_id and assets.get(q.media_asset_id) and assets[q.media_asset_id].media_type == MediaType.IMAGE), None)
            if not questions or any(not q.question_content.strip() or not q.accepted_answers or any(not a.strip() for a in q.accepted_answers) or not self._positive(q.score) for q in questions):
                issue("theory_questions", "Cần câu hỏi, đáp án chấp nhận và điểm hợp lệ.")
        elif kind == StationType.PATIENT_INTERVIEW:
            patient = patients.get(station.patient_profile_id)
            criteria = rubrics.get(station.id, [])
            maximum = sum(max((level.max_score for level in rubric.levels), default=0) for rubric in criteria)
            summary = {"patient": {"name": patient.name, "age": patient.age, "gender": patient.gender} if patient else None, "rubric_count": len(criteria)}
            preview = patient.avt_id if patient else None
            preview_text = (patient.description if patient else None) or preview_text or station.opening_message or ""
            if not patient:
                issue("patient_profile_id", "Chưa có hồ sơ bệnh nhân hợp lệ.")
            if not criteria or any(not r.title.strip() or not r.levels or any(not math.isfinite(l.min_score) or not math.isfinite(l.max_score) or l.min_score < 0 or l.max_score < l.min_score or not l.description.strip() for l in r.levels) for r in criteria):
                issue("rubrics", "Cần tiêu chí chấm và mức điểm hợp lệ.")
            if not math.isclose(maximum, station.max_score, rel_tol=1e-9, abs_tol=1e-9):
                issue("max_score", "Tổng điểm chưa khớp tiêu chí chấm; hãy lưu lại tiêu chí.")
        elif kind == StationType.VIDEO_CHECKPOINT:
            checkpoints = station.checkpoints
            maximum = sum(cp.score for cp in checkpoints)
            summary = {"checkpoint_count": len(checkpoints)}
            preview_text = preview_text or next((cp.question_content for cp in checkpoints if cp.question_content.strip()), "")
            video = assets.get(station.video_asset_id)
            if not video or video.media_type != MediaType.VIDEO:
                issue("video_asset_id", "Chưa có tài nguyên video hợp lệ.")
            if not self._positive(station.video_duration_seconds):
                issue("video_duration_seconds", "Mở video trong Studio và lưu lại để xác định thời lượng.")
            if any(not self._positive(cp.time_limit_seconds) for cp in checkpoints):
                issue("checkpoints", "Nhập thời gian trả lời cho từng mốc câu hỏi.")
            if station.video_duration_seconds and any(cp.timestamp_seconds > station.video_duration_seconds for cp in checkpoints):
                issue("checkpoints", "Mốc câu hỏi vượt quá thời lượng video.")
            if not checkpoints or any(not cp.question_content.strip() or not cp.accepted_answers or any(not a.strip() for a in cp.accepted_answers) or not self._positive(cp.score) for cp in checkpoints):
                issue("checkpoints", "Cần checkpoint, đáp án và điểm hợp lệ.")
            if [cp.timestamp_seconds for cp in checkpoints] != sorted(cp.timestamp_seconds for cp in checkpoints):
                issue("checkpoints", "Các mốc video chưa đúng thứ tự.")
        else:
            cfg = station.template_config
            maximum = (cfg.practice_max_score if station.runtime_mode == StationRuntimeMode.DECLARATIVE_TEMPLATE and cfg else sum(s.weight for s in station.sockets)) + sum(q.max_score for q in station.reasoning_questions)
            summary = {"runtime_mode": station.runtime_mode, "media_mode": cfg.media_mode if cfg else None, "interaction_type": cfg.interaction_type if cfg else None}
            preview_text = preview_text or (cfg.prompt if cfg else "")
            if station.runtime_mode == StationRuntimeMode.DECLARATIVE_TEMPLATE:
                if not cfg:
                    issue("template_config", "Thiếu cấu hình tương tác.")
                else:
                    interaction = cfg.interaction_type.value
                    if not self._positive(cfg.practice_max_score):
                        issue("template_config.practice_max_score", "Điểm thực hành phải hữu hạn và lớn hơn 0.")
                    if interaction != "sequence" and not (cfg.audio_asset_id if interaction == "audio-count" else cfg.visual_asset_id):
                        issue("template_config", "Chưa chọn tài nguyên cho tương tác.")
                    if interaction == "hotspot-sequence" and (not cfg.points or not cfg.correct_order_ids):
                        issue("template_config.points", "Chưa cấu hình mốc và thứ tự đáp án.")
                    if interaction == "sequence" and (not cfg.sequence_items or not cfg.correct_order_ids):
                        issue("template_config.sequence_items", "Chưa có bước và thứ tự đáp án.")
                    if interaction == "image-region" and (not cfg.regions or not cfg.correct_region_ids):
                        issue("template_config.regions", "Chưa có vùng đáp án.")
                    if interaction == "audio-count" and cfg.expected_count is None:
                        issue("template_config.expected_count", "Chưa có kết quả đếm chuẩn.")
                    visual = assets.get(cfg.visual_asset_id)
                    if visual and visual.media_type != (MediaType.MODEL_3D if cfg.media_mode == "MODEL_3D" else MediaType.IMAGE):
                        issue("template_config.visual_asset_id", "Tài nguyên nền không đúng loại ảnh hoặc mô hình đã cấu hình.")
                    audio = assets.get(cfg.audio_asset_id)
                    if audio and audio.media_type != MediaType.AUDIO:
                        issue("template_config.audio_asset_id", "Tài nguyên âm thanh không đúng định dạng.")
                    preview = visual.id if visual and (visual.media_type == MediaType.IMAGE or visual.preview_object_key) else None
            elif not station.bundle_entry_asset_id:
                issue("bundle_entry_asset_id", "Gói mô phỏng thiếu tệp chạy.")
        if not self._positive(maximum):
            issue("max_score", "Điểm tối đa phải hữu hạn và lớn hơn 0.")
        return {
            "station_id": str(station.id), "station_type": kind, "specialty_code": station.specialty_code,
            "specialty_name": specialty.name if specialty else None, "major_specialty": specialty.major_specialty if specialty else None,
            "title": station.title, "status": station.status, "time_limit": station.time_limit,
            "max_score": maximum if self._positive(maximum) else None, "ready_for_exam": not issues,
            "issues": issues, "summary": summary, "preview_asset_id": str(preview) if preview else None, "updated_at": station.updated_at,
            "preview_text": " ".join(preview_text.split())[:240],
        }

    async def preview_content(self, kind, station_id):
        """Admin-only content reading; never starts a session or signs model URLs."""
        station = await self.STATION_MODELS[kind].get(station_id)
        if not station or station.status == RecordStatus.DELETED:
            raise HTTPException(status_code=404, detail="Trạm đã bị xóa hoặc không còn tồn tại.")
        view = {"instruction": getattr(station, "instruction", None) or "", "questions": [], "criteria": [],
                "patient": None, "opening_message": None, "video_asset_id": None, "practice": None}
        def question(row, maximum=None):
            return {"question_content": row.question_content, "score": maximum if maximum is not None else row.score,
                    "accepted_answers": getattr(row, "accepted_answers", getattr(row, "accepted_keywords", [])),
                    "explanation": getattr(row, "explanation", None) or getattr(row, "rubric_criteria", None),
                    "media_asset_id": str(row.media_asset_id) if getattr(row, "media_asset_id", None) else None,
                    "timestamp_seconds": getattr(row, "timestamp_seconds", None)}
        if kind == StationType.THEORY:
            view["questions"] = [question(q) for q in station.theory_questions]
        elif kind == StationType.PATIENT_INTERVIEW:
            patient = await PatientProfile.get(station.patient_profile_id)
            if patient:
                view["patient"] = {"name": patient.name, "age": patient.age, "gender": patient.gender, "description": patient.description}
            view["opening_message"] = station.opening_message
            criteria = await Rubric.find({"station_id": station.id}).sort("display_order").to_list()
            view["criteria"] = [{"title": r.title, "description": r.description,
                "levels": [{"min_score": l.min_score, "max_score": l.max_score, "description": l.description} for l in r.levels]} for r in criteria]
        elif kind == StationType.VIDEO_CHECKPOINT:
            view["video_asset_id"] = str(station.video_asset_id) if station.video_asset_id else None
            view["questions"] = [question(q) for q in station.checkpoints]
        else:
            view["questions"] = [question(q, q.max_score) for q in station.reasoning_questions]
            cfg = station.template_config
            if cfg:
                activities = ({p.id: p.label for p in cfg.points} or
                    {p["id"]: p.get("text", "") for p in cfg.sequence_items} or {r.id: r.label for r in cfg.regions})
                correct_ids = cfg.correct_order_ids or cfg.correct_region_ids
                answers = [activities[i] for i in correct_ids if i in activities]
                if cfg.expected_count is not None:
                    answers.append(f"Số lần cần ghi nhận: {cfg.expected_count}")
                view["practice"] = {"prompt": cfg.prompt, "activities": list(activities.values()),
                    "answers": answers, "explanation": cfg.answer_explanation}
            else:
                view["practice"] = {"prompt": "", "activities": [s.label for s in station.sockets if s.label],
                    "answers": [], "explanation": None}
        return view

    async def list_stations(self, *, page=1, page_size=20, specialty_code=None, station_ids=None, station_type=None, status_filter=None, q=""):
        # Union only lightweight references. Full content/dependencies are loaded for this page.
        stages = []
        sources = []
        for kind, model in self.STATION_MODELS.items():
            if station_type and kind != station_type:
                continue
            query = {"status": status_filter or {"$ne": RecordStatus.DELETED}}
            if specialty_code:
                query["specialty_code"] = specialty_code
            if station_ids is not None:
                query["_id"] = {"$in": station_ids}
            if q.strip():
                query["title"] = {"$regex": re.escape(q.strip()), "$options": "i"}
            sources.append((model, [{"$match": query}, {"$project": {"_id": 1, "updated_at": 1, "kind": {"$literal": kind.value}}}]))
        model, first = sources[0]
        stages.extend(first)
        for other, pipeline in sources[1:]:
            stages.append({"$unionWith": {"coll": other.Settings.name, "pipeline": pipeline}})
        stages.append({"$facet": {
            "count": [{"$count": "total"}],
            "page": [{"$sort": {"updated_at": -1, "kind": -1, "_id": -1}}, {"$skip": (page - 1) * page_size}, {"$limit": page_size}],
        }})
        result = (await model.get_motor_collection().aggregate(stages).to_list(length=1))[0]
        refs, items = result["page"], {}
        for kind in self.STATION_MODELS:
            ids = [ref["_id"] for ref in refs if ref["kind"] == kind.value]
            if ids:
                rows = await self._station_catalog(station_ids=ids, station_type=kind, specialty_code=specialty_code, status_filter=status_filter)
                items.update({(row["station_type"], row["station_id"]): row for row in rows})
        ordered = [items[(StationType(ref["kind"]), str(ref["_id"]))] for ref in refs if (StationType(ref["kind"]), str(ref["_id"])) in items]
        return {"items": ordered, "total": result["count"][0]["total"] if result["count"] else 0, "page": page, "page_size": page_size}

    async def assert_ready(self, station, kind):
        specialties = {row.code: row for row in await Specialty.find_all().to_list()}
        patients, rubrics = {}, {}
        if kind == StationType.PATIENT_INTERVIEW:
            patient = await PatientProfile.get(station.patient_profile_id)
            if patient:
                patients[patient.id] = patient
            rubrics[station.id] = await Rubric.find({"station_id": station.id}).to_list() if station.id else []
        refs = self._asset_refs(kind, station, patients)
        assets = {row.id: row for row in await MediaAsset.find({"_id": {"$in": list(refs)}}).to_list()} if refs else {}
        item = self._catalog_item(kind, station, specialties, patients, rubrics, assets)
        issues = [issue for issue in item["issues"] if issue["path"] != "status"]
        if issues:
            raise HTTPException(status_code=422, detail={"code": "STATION_NOT_READY", "message_vi": "Trạm chưa đủ dữ liệu để kích hoạt.", "issues": issues})

    def __init__(self, minio_client: Optional[MinioClient] = None):
        self._minio_client = minio_client

    @property
    def minio_client(self) -> MinioClient:
        if self._minio_client is None:
            self._minio_client = build_osce_minio_client()
        return self._minio_client

    def _presign_asset_url(self, object_key: Optional[str], content_encoding: Optional[str] = None) -> str:
        if not object_key:
            return ""
        headers: Dict[str, str] = {"response-cache-control": "public, max-age=31536000, immutable"}
        if content_encoding == "br":
            headers["response-content-encoding"] = "br"
        try:
            return self.minio_client.presigned_get_url(
                object_key,
                expires=timedelta(hours=1),
                response_headers=headers,
            )
        except Exception:
            return ""

    async def _usage_counts(self) -> Dict[str, int]:
        stations = await Clinical3DStation.find_all().to_list()
        counts: Dict[str, int] = {}
        for st in stations:
            refs = {str(rid) for rid in self._asset_refs(StationType.CLINICAL_3D, st, {})}
            if st.template_config:
                if st.template_config.visual_asset_id:
                    refs.add(str(st.template_config.visual_asset_id))
                if st.template_config.audio_asset_id:
                    refs.add(str(st.template_config.audio_asset_id))
            for rid in refs:
                counts[rid] = counts.get(rid, 0) + 1
        for station in await TheoryStation.find_all().to_list():
            for rid in {str(q.media_asset_id) for q in station.theory_questions if q.media_asset_id}:
                counts[rid] = counts.get(rid, 0) + 1
        for station in await VideoCheckpointStation.find_all().to_list():
            rid = str(station.video_asset_id)
            counts[rid] = counts.get(rid, 0) + 1
        for patient in await PatientProfile.find({"avt_id": {"$ne": None}}).to_list():
            rid = str(patient.avt_id)
            counts[rid] = counts.get(rid, 0) + 1
        from models.station_attempt import StationAttempt
        for attempt in await StationAttempt.find({"content_snapshot": {"$ne": None}}).to_list():
            for asset in attempt.content_snapshot.assets:
                rid = str(asset.id)
                counts[rid] = counts.get(rid, 0) + 1
        return counts

    async def list_assets(
        self,
        specialty: Optional[str] = None,
        media_type: Optional[str] = None,
        search: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        query: Dict[str, Any] = {"scope": AssetScope.SHARED_LIBRARY}
        if specialty and specialty != "Tất cả":
            query["specialty"] = specialty
        if media_type:
            query["media_type"] = media_type

        assets = await MediaAsset.find(query).sort("-created_at").to_list()
        counts = await self._usage_counts()

        keyword = (search or "").strip().lower()
        items: List[Dict[str, Any]] = []
        for asset in assets:
            if keyword:
                haystack = f"{asset.title or ''} {asset.original_filename} {asset.folder_label or ''} {asset.specialty or ''}".lower()
                if keyword not in haystack:
                    continue
            items.append({
                "id": str(asset.id),
                "media_type": asset.media_type.value if hasattr(asset.media_type, "value") else str(asset.media_type),
                "title": asset.title or asset.original_filename,
                "original_filename": asset.original_filename,
                "mime_type": asset.mime_type,
                "size_bytes": asset.size_bytes,
                "specialty": asset.specialty or "Dùng chung",
                "folder_label": asset.folder_label or "",
                "author": asset.author or "",
                "license": asset.license or "",
                "attribution": asset.attribution or "",
                "source_url": asset.source_url,
                "url": self._presign_asset_url(asset.object_key, asset.content_encoding),
                "preview_url": self._presign_asset_url(asset.preview_object_key) if asset.preview_object_key else "",
                "usage_count": counts.get(str(asset.id), 0),
                "created_at": asset.created_at,
            })
        return items

    async def upload_asset(
        self,
        filename: str,
        raw_bytes: bytes,
        title: str,
        specialty: str = "Dùng chung",
        folder_label: str = "",
        author: str = "",
        license_name: str = "",
        attribution: str = "",
        source_url: Optional[str] = None,
        thumbnail_filename: Optional[str] = None,
        thumbnail_bytes: Optional[bytes] = None,
    ) -> Dict[str, Any]:
        media_type, mime_type = infer_media_type(filename)
        validate_upload_size(media_type, len(raw_bytes))
        if mime_type == "image/svg+xml":
            validate_safe_svg(raw_bytes)

        safe_name = sanitize_filename(filename)
        asset_id = PydanticObjectId()
        folder = library_folder_for_media(media_type)
        object_key = f"library/{folder}/{asset_id}/{safe_name}"

        preview_object_key: Optional[str] = None
        thumb_mime: Optional[str] = None
        if thumbnail_bytes and thumbnail_filename:
            if len(thumbnail_bytes) > MAX_THUMBNAIL_BYTES:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Ảnh đại diện vượt quá giới hạn 5 MB",
                )
            thumb_ext = os.path.splitext(thumbnail_filename)[1].lower()
            if thumb_ext not in ALLOWED_THUMBNAIL_EXTENSIONS:
                raise HTTPException(
                    status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                    detail="Ảnh đại diện chỉ hỗ trợ PNG, JPEG, WebP hoặc SVG",
                )
            thumb_mime = ALLOWED_THUMBNAIL_EXTENSIONS[thumb_ext]
            if thumb_mime == "image/svg+xml":
                validate_safe_svg(thumbnail_bytes)
            preview_object_key = f"library/{folder}/{asset_id}/preview{thumb_ext}"

        if not self.minio_client.bucket_exists(self.minio_client.bucket_name):
            self.minio_client.client.make_bucket(self.minio_client.bucket_name)

        self.minio_client.upload(
            object_key,
            io.BytesIO(raw_bytes),
            length=len(raw_bytes),
            content_type=mime_type,
        )

        if preview_object_key and thumbnail_bytes and thumb_mime:
            self.minio_client.upload(
                preview_object_key,
                io.BytesIO(thumbnail_bytes),
                length=len(thumbnail_bytes),
                content_type=thumb_mime,
            )

        asset = MediaAsset(
            id=asset_id,
            media_type=media_type,
            scope=AssetScope.SHARED_LIBRARY,
            object_key=object_key,
            original_filename=safe_name,
            mime_type=mime_type,
            size_bytes=len(raw_bytes),
            title=title.strip() or safe_name,
            specialty=specialty.strip() or "Dùng chung",
            folder_label=folder_label.strip(),
            author=author.strip(),
            license=license_name.strip(),
            attribution=attribution.strip(),
            source_url=source_url,
            preview_object_key=preview_object_key,
        )
        await asset.insert()

        return {
            "id": str(asset.id),
            "media_type": asset.media_type.value,
            "title": asset.title,
            "original_filename": asset.original_filename,
            "mime_type": asset.mime_type,
            "specialty": asset.specialty,
            "folder_label": asset.folder_label,
            "author": asset.author or "",
            "license": asset.license or "",
            "attribution": asset.attribution or "",
            "source_url": asset.source_url,
            "size_bytes": asset.size_bytes,
            "url": self._presign_asset_url(asset.object_key),
            "preview_url": self._presign_asset_url(asset.preview_object_key) if asset.preview_object_key else "",
            "usage_count": 0,
        }

    async def update_asset(
        self,
        asset_id: PydanticObjectId,
        title: Optional[str] = None,
        specialty: Optional[str] = None,
        folder_label: Optional[str] = None,
        author: Optional[str] = None,
        license_name: Optional[str] = None,
        attribution: Optional[str] = None,
        source_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        asset = await MediaAsset.get(asset_id)
        if not asset or asset.scope != AssetScope.SHARED_LIBRARY:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài nguyên trong kho")

        if title is not None:
            asset.title = title.strip()
        if specialty is not None:
            asset.specialty = specialty.strip()
        if folder_label is not None:
            asset.folder_label = folder_label.strip()
        if author is not None:
            asset.author = author.strip()
        if license_name is not None:
            asset.license = license_name.strip()
        if attribution is not None:
            asset.attribution = attribution.strip()
        if source_url is not None:
            asset.source_url = source_url.strip() or None
        asset.updated_at = datetime.utcnow()
        await asset.save()

        return {
            "success": True,
            "message": "Đã cập nhật tài nguyên thành công.",
            "id": str(asset.id),
            "title": asset.title,
        }

    async def delete_asset(self, asset_id: PydanticObjectId) -> Dict[str, Any]:
        asset = await MediaAsset.get(asset_id)
        if not asset or asset.scope != AssetScope.SHARED_LIBRARY:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tài nguyên trong kho")

        counts = await self._usage_counts()
        usage_count = counts.get(str(asset.id), 0)
        if usage_count > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Tài nguyên này đang được sử dụng trong {usage_count} trạm thi, không thể xóa.",
            )

        try:
            self.minio_client.delete_object(asset.object_key)
            if asset.preview_object_key:
                self.minio_client.delete_object(asset.preview_object_key)
        except Exception:
            pass

        await asset.delete()
        return {
            "success": True,
            "message": "Đã xóa tài nguyên thành công.",
            "id": str(asset_id),
        }
