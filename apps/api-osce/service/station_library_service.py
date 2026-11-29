import io
import os
import re
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

from beanie import PydanticObjectId
from fastapi import HTTPException, status

from config.config import Settings
from core.minio_client import MinioClient
from models.clinical_3d_station import Clinical3DStation
from models.enums import AssetScope, MediaType, RecordStatus
from models.media_asset import MediaAsset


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
        stations = await Clinical3DStation.find({"status": {"$ne": RecordStatus.DELETED}}).to_list()
        counts: Dict[str, int] = {}
        for st in stations:
            refs = set(str(rid) for rid in (st.referenced_library_asset_ids or []))
            if st.template_config:
                if st.template_config.visual_asset_id:
                    refs.add(str(st.template_config.visual_asset_id))
                if st.template_config.audio_asset_id:
                    refs.add(str(st.template_config.audio_asset_id))
            for rid in refs:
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
