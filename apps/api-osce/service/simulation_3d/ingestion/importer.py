import os
import re
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any
from beanie import PydanticObjectId

from config.config import Settings
from core.minio_client import MinioClient
from models.clinical_3d_station import (
    Clinical3DStation,
    StationSocketItem,
    SocketFeedbackConfig,
    TelemetryRuleConfig,
    ReasoningQuestionItem,
)
from models.enums import MediaType, RecordStatus, StationRuntimeMode
from models.media_asset import MediaAsset
from models.station_bank import StationBank
from service.simulation_3d.ingestion.validator import ValidationResult
from service.crud.station_bank_service import StationBankService


@dataclass
class ImportResult:
    success: bool
    station_id: str
    station_code: str
    title: str
    specialty: str
    time_limit: int
    landmarks_detected: List[str]
    asset_count: int
    total_size_bytes: int
    preview_url: str
    status: str
    errors: List[str] = field(default_factory=list)


class StationIngestionImporter:

    MIME_TYPES = {
        ".html": "text/html",
        ".htm": "text/html",
        ".js": "application/javascript",
        ".mjs": "application/javascript",
        ".css": "text/css",
        ".glb": "model/gltf-binary",
        ".gltf": "model/gltf+json",
        ".bin": "application/octet-stream",
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".ogg": "audio/ogg",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".svg": "image/svg+xml",
        ".json": "application/json",
    }

    def __init__(self, minio_client: Optional[MinioClient] = None):
        if minio_client:
            self.minio_client = minio_client
        else:
            settings = Settings()
            endpoint = settings.MINIO_ENDPOINT or "localhost:33041"
            root_user = settings.MINIO_ROOT_USER or "admin"
            root_pwd = settings.MINIO_ROOT_PASSWORD or "httt@2026"
            bucket = settings.MINIO_BUCKET or "osce-media"
            self.minio_client = MinioClient(
                endpoint=endpoint,
                public_url=settings.MINIO_PUBLIC_URL,
                region=settings.MINIO_REGION,
                access_key=root_user,
                secret_key=root_pwd,
                bucket_name=bucket,
                secure=False,
            )

    def _ensure_bucket(self, bucket_name: str) -> None:
        try:
            if not self.minio_client.bucket_exists(bucket_name):
                self.minio_client.client.make_bucket(bucket_name)
        except Exception:
            pass

    async def _save_or_update_media_asset(
        self,
        media_type: MediaType,
        object_key: str,
        original_filename: str,
        mime_type: str,
        size_bytes: int,
    ) -> MediaAsset:
        asset = await MediaAsset.find_one(MediaAsset.object_key == object_key)
        if asset:
            asset.mime_type = mime_type
            asset.size_bytes = size_bytes
            asset.updated_at = datetime.utcnow()
            await asset.save()
            return asset

        asset = MediaAsset(
            media_type=media_type,
            object_key=object_key,
            original_filename=original_filename,
            mime_type=mime_type,
            size_bytes=size_bytes,
        )
        await asset.save()
        return asset

    async def import_package(self, validation_result: ValidationResult, station_bank_id=None, created_by=None) -> ImportResult:
        bank = await StationBank.get(station_bank_id) if station_bank_id else None
        if not bank:
            raise ValueError("Chọn kho đích hợp lệ trước khi nhập ZIP.")
        specialty = await StationBankService.check_bank_specialty(bank)
        code = validation_result.manifest.get("station_code", "") if validation_result.manifest else ""
        if not isinstance(code, str) or not code.strip() or code in (".", "..") or any(character in code for character in ("/", "\\", "\x00")):
            raise ValueError("Mã trạm trong ZIP không hợp lệ.")
        prefix = f"stations/{code}/revisions/{uuid.uuid4().hex}/"
        failure = ImportResult(False, "", code, "", specialty.name, 0, [], 0,
            validation_result.total_size_bytes, "", "FAILED")
        try:
            result = await self._import_revision(validation_result, bank, specialty.name, prefix, created_by)
            if result.success:
                return result
            failure = result
        except Exception:
            failure.errors = ["Nhập gói thất bại; nguồn đang dùng không bị ghi đè. Hãy kiểm tra và thử lại."]
        # If the final write committed but its acknowledgement was lost, retain
        # this revision. Never delete files that the source may already use.
        try:
            committed = await Clinical3DStation.find_one({"station_code": code, "bundle_prefix": prefix})
            if not committed:
                self.minio_client.delete_prefix(prefix)
                await MediaAsset.find({"object_key": {"$regex": "^" + re.escape(prefix)}}).delete()
        except Exception:
            failure.errors.append("Chưa xác nhận được dọn revision lỗi; cần kiểm tra lại trước khi dọn thủ công.")
        return failure

    async def _import_revision(
        self,
        validation_result: ValidationResult,
        bank: StationBank,
        specialty_name: str,
        prefix: str,
        created_by: Optional[PydanticObjectId] = None,
    ) -> ImportResult:
        if not validation_result.is_valid:
            return ImportResult(
                success=False,
                station_id="",
                station_code="",
                title="",
                specialty="",
                time_limit=0,
                landmarks_detected=[],
                asset_count=0,
                total_size_bytes=0,
                preview_url="",
                status="FAILED",
                errors=validation_result.errors,
            )

        manifest = validation_result.manifest
        package_root = validation_result.package_root
        station_code = manifest["station_code"]
        known_files = {name.replace("\\", "/") for name in validation_result.asset_files}
        referenced_files = [manifest.get("entry_point"), manifest.get("model_file")]
        referenced_files.extend(socket.get("audio_file") for socket in manifest.get("sockets", []))
        if any(name.replace("\\", "/") not in known_files for name in referenced_files if name):
            raise ValueError("Tài nguyên tham chiếu phải nằm trong gói ZIP đã kiểm tra.")
        bucket_name = self.minio_client.bucket_name
        self._ensure_bucket(bucket_name)

        uploaded_assets: Dict[str, MediaAsset] = {}
        uploaded_count = 0

        for rel_path in validation_result.asset_files:
            file_path = os.path.join(package_root, rel_path)
            if not os.path.isfile(file_path):
                raise ValueError("Tệp trong gói không còn tồn tại trong lúc nhập.")

            object_key = prefix + rel_path.replace("\\", "/")
            ext = os.path.splitext(rel_path)[1].lower()
            content_type = self.MIME_TYPES.get(ext, "application/octet-stream")
            file_size = os.path.getsize(file_path)

            metadata = {}
            if ext in (".glb", ".gltf", ".bin", ".wav", ".mp3", ".ogg", ".png", ".jpg", ".jpeg", ".svg", ".wasm", ".js", ".css"):
                metadata = {"Cache-Control": "public, max-age=31536000, immutable"}
            elif ext in (".html", ".htm"):
                metadata = {"Cache-Control": "no-cache"}

            try:
                self.minio_client.client.fput_object(
                    bucket_name,
                    object_key,
                    file_path,
                    content_type=content_type,
                    metadata=metadata,
                )
                uploaded_count += 1
            except Exception as e:
                return ImportResult(
                    success=False,
                    station_id="",
                    station_code=station_code,
                    title=manifest.get("title", ""),
                    specialty=manifest.get("specialty", ""),
                    time_limit=0,
                    landmarks_detected=[],
                    asset_count=uploaded_count,
                    total_size_bytes=validation_result.total_size_bytes,
                    preview_url="",
                    status="FAILED",
                    errors=[f"Lỗi tải tệp lên MinIO '{rel_path}': {str(e)}"],
                )

        entry_point = manifest.get("entry_point")
        entry_asset: Optional[MediaAsset] = None
        if entry_point:
            entry_key = prefix + entry_point.replace("\\", "/")
            entry_path = os.path.join(package_root, entry_point)
            entry_size = os.path.getsize(entry_path) if os.path.exists(entry_path) else 0
            entry_asset = await self._save_or_update_media_asset(
                media_type=MediaType.HTML_BUNDLE,
                object_key=entry_key,
                original_filename=os.path.basename(entry_point),
                mime_type="text/html",
                size_bytes=entry_size,
            )

        model_file = manifest.get("model_file")
        model_asset: Optional[MediaAsset] = None
        if model_file:
            model_key = prefix + model_file.replace("\\", "/")
            model_path = os.path.join(package_root, model_file)
            model_size = os.path.getsize(model_path) if os.path.exists(model_path) else 0
            model_asset = await self._save_or_update_media_asset(
                media_type=MediaType.MODEL_3D,
                object_key=model_key,
                original_filename=os.path.basename(model_file),
                mime_type="model/gltf-binary",
                size_bytes=model_size,
            )

        socket_items: List[StationSocketItem] = []
        for s in manifest.get("sockets", []):
            audio_asset_id: Optional[PydanticObjectId] = None
            audio_file = s.get("audio_file")
            if audio_file:
                audio_key = prefix + audio_file.replace("\\", "/")
                audio_path = os.path.join(package_root, audio_file)
                audio_size = os.path.getsize(audio_path) if os.path.exists(audio_path) else 0
                audio_asset = await self._save_or_update_media_asset(
                    media_type=MediaType.AUDIO,
                    object_key=audio_key,
                    original_filename=os.path.basename(audio_file),
                    mime_type=self.MIME_TYPES.get(os.path.splitext(audio_file)[1].lower(), "audio/wav"),
                    size_bytes=audio_size,
                )
                audio_asset_id = audio_asset.id

            feedback_cfg = SocketFeedbackConfig(
                audio_asset_id=audio_asset_id,
                animation_clip=s.get("animation_clip"),
                vfx_type=s.get("vfx_type"),
                haptic=s.get("haptic", False),
            )

            socket_items.append(
                StationSocketItem(
                    socket_id=s["socket_id"],
                    label=s["label"],
                    interaction_type=s.get("interaction_type", "PROXIMITY"),
                    tolerance_radius_m=float(s.get("tolerance_radius_m", 0.05)),
                    required_duration_seconds=float(s["required_duration_seconds"]) if s.get("required_duration_seconds") is not None else None,
                    required_angle_deg=s.get("required_angle_deg"),
                    required_frequency=s.get("required_frequency"),
                    weight=float(s.get("weight", 1.0)),
                    feedback=feedback_cfg,
                )
            )

        telemetry_rules_raw = manifest.get("telemetry_rules", {})
        telemetry_rules = TelemetryRuleConfig(
            enforce_order=telemetry_rules_raw.get("enforce_order", False),
            expected_order=telemetry_rules_raw.get("expected_order", []),
            passing_threshold_score=float(telemetry_rules_raw.get("passing_threshold_score", 5.0)),
            weights=telemetry_rules_raw.get("weights", {}),
        )

        reasoning_questions: List[ReasoningQuestionItem] = []
        station = await Clinical3DStation.find_one(Clinical3DStation.station_code == station_code)
        for index, q in enumerate(manifest.get("reasoning_questions", [])):
            identity = q.get("id") or q.get("_id")
            if not identity and station and index < len(station.reasoning_questions):
                identity = station.reasoning_questions[index].id
            reasoning_questions.append(
                ReasoningQuestionItem(
                    **({"id": PydanticObjectId(identity)} if identity else {}),
                    question_content=q["question_content"],
                    accepted_keywords=q.get("accepted_keywords", []),
                    rubric_criteria=q.get("rubric_criteria"),
                    max_score=float(q.get("max_score", 2.0)),
                )
            )

        if not station:
            station = Clinical3DStation(
                station_bank_id=bank.id,
                station_code=station_code,
                title=manifest["title"],
                specialty=specialty_name,
                time_limit=int(manifest.get("time_limit_seconds", 300)),
                instruction=manifest.get("instruction"),
                bundle_entry_asset_id=entry_asset.id if entry_asset else None,
                bundle_prefix=prefix,
                model_asset_id=model_asset.id if model_asset else None,
                surface_mesh_name=manifest.get("surface_mesh_name", "PatientSurface"),
                sockets=socket_items,
                telemetry_rules=telemetry_rules,
                reasoning_questions=reasoning_questions,
                status=RecordStatus.ACTIVE,
                created_by=created_by,
            )
        else:
            station.title = manifest["title"]
            if station.runtime_mode != StationRuntimeMode.CUSTOM_BUNDLE or station.status == RecordStatus.DELETED:
                raise ValueError("Mã trạm đã thuộc nguồn khác hoặc đã xóa; hãy dùng mã khác.")
            station.station_bank_id = bank.id
            station.specialty = specialty_name
            station.time_limit = int(manifest.get("time_limit_seconds", 300))
            station.instruction = manifest.get("instruction")
            station.bundle_entry_asset_id = entry_asset.id if entry_asset else None
            station.model_asset_id = model_asset.id if model_asset else None
            station.bundle_prefix = prefix
            station.surface_mesh_name = manifest.get("surface_mesh_name", "PatientSurface")
            station.sockets = socket_items
            station.telemetry_rules = telemetry_rules
            station.reasoning_questions = reasoning_questions
            station.status = RecordStatus.ACTIVE
            station.updated_at = datetime.utcnow()

        await station.save()

        preview_url = ""
        if entry_point:
            entry_key = prefix + entry_point.replace("\\", "/")
            try:
                preview_url = self.minio_client.presigned_get_url(
                    filename=entry_key,
                    bucket_name=bucket_name,
                    expires=timedelta(hours=1),
                )
            except Exception:
                preview_url = ""

        return ImportResult(
            success=True,
            station_id=str(station.id),
            station_code=station_code,
            title=station.title,
            specialty=station.specialty,
            time_limit=station.time_limit,
            landmarks_detected=validation_result.landmarks_detected,
            asset_count=uploaded_count,
            total_size_bytes=validation_result.total_size_bytes,
            preview_url=preview_url,
            status=station.status.value,
        )
