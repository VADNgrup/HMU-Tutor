import asyncio
import io
import os
import uuid
import re
import logging
from datetime import timedelta
from typing import Optional

from beanie import PydanticObjectId
from fastapi import HTTPException

from config.config import Settings
from core.minio_client import MinioClient
from helpers import MediaAssetHelper, SessionHelper, StationAttemptHelper
from models.enums import MediaType
from models.media_asset import MediaAsset
from schemas.media_asset import MediaAssetRegister

_CATEGORY_PREFIXES = {
    "patient_avatar": "content/patient-avatars",
    "station_resource": "content/station-resources",
}


class MediaAssetService:
    def __init__(self):
        self.helper = MediaAssetHelper()
        self.session_helper = SessionHelper()
        self.attempt_helper = StationAttemptHelper()
        settings = Settings()
        self.minio_client = MinioClient(
            endpoint=settings.MINIO_ENDPOINT,
            public_url=settings.MINIO_PUBLIC_URL,
            region=settings.MINIO_REGION,
            access_key=settings.MINIO_ROOT_USER,
            secret_key=settings.MINIO_ROOT_PASSWORD,
            bucket_name=settings.MINIO_BUCKET,
            secure=False,
        )

    def _build_object_key(
        self, original_filename: str, category: str,
        session_id: Optional[PydanticObjectId] = None, attempt_id: Optional[PydanticObjectId] = None,
    ) -> str:
        file_extension = os.path.splitext(original_filename)[1]
        filename = f"{uuid.uuid4().hex}{file_extension}"

        if category == "session_audio":
            if not session_id or not attempt_id:
                raise HTTPException(status_code=400, detail="session_id and attempt_id required for session_audio")
            return f"sessions/{session_id}/attempts/{attempt_id}/audio/{filename}"
        if category in _CATEGORY_PREFIXES:
            return f"{_CATEGORY_PREFIXES[category]}/{filename}"
        raise HTTPException(status_code=400, detail=f"Unsupported category: {category}")

    def generate_upload_url(
        self, original_filename: str, category: str,
        session_id: Optional[PydanticObjectId] = None, attempt_id: Optional[PydanticObjectId] = None,
    ) -> dict:
        if not original_filename:
            raise HTTPException(status_code=400, detail="Filename required")

        object_key = self._build_object_key(original_filename, category, session_id, attempt_id)

        try:
            upload_url = self.minio_client.presigned_put_url(filename=object_key, expires=timedelta(minutes=10))
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Cannot generate upload URL: {str(e)}")

        return {"upload_url": upload_url, "object_key": object_key}

    async def upload_bytes(
        self, data: bytes, original_filename: str, media_type: MediaType, category: str, mime_type: str,
        session_id: Optional[PydanticObjectId] = None, attempt_id: Optional[PydanticObjectId] = None,
    ) -> MediaAsset:
        object_key = self._build_object_key(original_filename, category, session_id, attempt_id)
        await asyncio.to_thread(
            self.minio_client.upload,
            object_key,
            io.BytesIO(data),
            length=len(data),
            content_type=mime_type,
        )

        asset = MediaAsset(
            media_type=media_type, object_key=object_key, original_filename=original_filename,
            mime_type=mime_type, size_bytes=len(data),
        )
        return await self.helper.create(asset)

    async def register(self, payload: MediaAssetRegister) -> MediaAsset:
        existing = await self.helper.get_by_object_key(payload.object_key)
        if existing:
            return existing

        info = await asyncio.to_thread(self.minio_client.stat_file, payload.object_key, nullable=True)
        if not info:
            raise HTTPException(status_code=400, detail="File not found in storage, upload before registering")

        stored_size = getattr(info, "size", None)
        if stored_size is not None and stored_size != payload.size_bytes:
            raise HTTPException(status_code=400, detail="size_bytes does not match uploaded file")

        stored_type = getattr(info, "content_type", None)
        if stored_type and stored_type.split(";", 1)[0].lower() != payload.mime_type.split(";", 1)[0].lower():
            raise HTTPException(status_code=400, detail="mime_type does not match uploaded file")

        asset = MediaAsset(**payload.model_dump())
        return await self.helper.create(asset)

    async def generate_view_url(self, object_key: str, expired_minutes: int = 10) -> str:
        exists = await asyncio.to_thread(self.minio_client.file_exists, object_key, nullable=True)
        if not object_key or not exists:
            raise HTTPException(status_code=404, detail="Media file not found in storage")
        return await asyncio.to_thread(
            self.minio_client.presigned_get_url,
            object_key,
            nullable=True,
            expires=timedelta(minutes=expired_minutes),
        )

    async def cleanup_preview_audio(self, session_id: PydanticObjectId) -> bool:
        """Delete only unreferenced audio owned by an expired preview session."""
        from models.session import Session
        from service.station_library_service import StationLibraryService
        session = await Session.get(session_id)
        if not session or session.purpose != "PREVIEW":
            return False
        prefix = f"sessions/{session_id}/attempts/"
        assets = await MediaAsset.find({"object_key": {"$regex": "^" + re.escape(prefix)}}).to_list()
        if not assets: return True
        counts = await StationLibraryService()._usage_counts()
        success = True
        for asset in assets:
            if self._audio_target(asset.object_key) is None or counts.get(str(asset.id), 0): continue
            try:
                await asyncio.to_thread(self.minio_client.delete_object, asset.object_key)
                await asset.delete()
            except Exception:
                success = False
                logging.getLogger(__name__).exception("Could not clean expired preview audio %s", asset.id)
        return success

    async def view_url(
        self, asset_id: PydanticObjectId, user_id: PydanticObjectId, is_admin: bool = False
    ) -> str:
        asset = await self.helper.get_by_id(asset_id)
        if not asset:
            raise HTTPException(status_code=404, detail="Media asset not found")
        target = self._audio_target(asset.object_key)
        if target:
            await self.validate_audio_target(target[0], target[1], user_id, is_admin)
        return await self.generate_view_url(asset.object_key)

    async def download_audio_bytes(
        self, asset_id: PydanticObjectId, session_id: PydanticObjectId, attempt_id: PydanticObjectId
    ) -> tuple[bytes, MediaAsset]:
        asset = await self.helper.get_by_id(asset_id)
        if not asset:
            raise HTTPException(status_code=404, detail="Media asset not found")
        if asset.media_type != MediaType.AUDIO:
            raise HTTPException(status_code=400, detail="Media asset is not audio")
        if self._audio_target(asset.object_key) != (session_id, attempt_id):
            raise HTTPException(status_code=403, detail="Audio asset does not belong to this attempt")
        data = await asyncio.to_thread(self.minio_client.download, asset.object_key)
        return data, asset

    async def validate_audio_target(
        self,
        session_id: PydanticObjectId,
        attempt_id: PydanticObjectId,
        user_id: PydanticObjectId,
        is_admin: bool = False,
    ) -> None:
        session = await self.session_helper.get_by_id(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        if not is_admin and session.user_id != user_id:
            raise HTTPException(status_code=403, detail="Session does not belong to current user")
        attempt = await self.attempt_helper.get_by_id(attempt_id)
        if not attempt or attempt.session_id != session_id:
            raise HTTPException(status_code=404, detail="Attempt not found in session")

    async def validate_object_key_access(
        self, object_key: str, user_id: PydanticObjectId, is_admin: bool = False
    ) -> None:
        target = self._audio_target(object_key)
        if not target:
            if not is_admin:
                raise HTTPException(status_code=403, detail="Only session audio can be registered by users")
            return
        await self.validate_audio_target(target[0], target[1], user_id, is_admin)

    @staticmethod
    def _audio_target(object_key: str) -> Optional[tuple[PydanticObjectId, PydanticObjectId]]:
        parts = object_key.split("/")
        if len(parts) < 6 or parts[0] != "sessions" or parts[2] != "attempts" or parts[4] != "audio":
            return None
        try:
            return PydanticObjectId(parts[1]), PydanticObjectId(parts[3])
        except Exception:
            return None
