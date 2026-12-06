from beanie import PydanticObjectId
from fastapi import APIRouter, Body, Depends, HTTPException, Query
import re

from auth.current_user import get_current_user, require_role
from models.media_asset import MediaAsset
from models.enums import MediaType, UserRole
from models.user import User
from schemas.media_asset import MediaAssetRegister, PresignedUploadUrlRequest
from service.media.media_service import MediaAssetService

router = APIRouter()
media_asset_service = MediaAssetService()
author_role = require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER)


@router.get("/assets", dependencies=[Depends(author_role)])
async def list_author_assets(media_type: MediaType, q: str = "", page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100)):
    query = {"media_type": media_type, "object_key": {"$not": {"$regex": "^sessions/"}}}
    if q.strip():
        query["original_filename"] = {"$regex": re.escape(q.strip()), "$options": "i"}
    result = await media_asset_service.helper.get_list_page(query, page, page_size, sort=[("created_at", -1), ("_id", -1)])
    return {"items": [{"id": str(asset.id), "original_filename": asset.original_filename, "media_type": asset.media_type,
        "mime_type": asset.mime_type, "size_bytes": asset.size_bytes} for asset in result["data"]], "total": result["total_records"], "page": page, "page_size": page_size}


@router.post("/files/presigned-upload-url")
async def get_presigned_upload_url(
    payload: PresignedUploadUrlRequest = Body(...), user: User = Depends(get_current_user)
):
    is_author = user.role in (UserRole.SYSTEM_ADMIN, UserRole.TEACHER)
    if payload.media_type != MediaType.AUDIO and not is_author:
        raise HTTPException(status_code=403, detail="Not allowed to upload this media type")
    if not is_author and payload.category != "session_audio":
        raise HTTPException(status_code=403, detail="Users can only upload session audio")
    if payload.category == "session_audio":
        await media_asset_service.validate_audio_target(
            payload.session_id, payload.attempt_id, user.id, user.role == UserRole.SYSTEM_ADMIN
        )
    result = media_asset_service.generate_upload_url(
        payload.original_filename, payload.category, payload.session_id, payload.attempt_id
    )
    return {"status": "success", "data": result}


@router.post("/assets")
async def register_asset(payload: MediaAssetRegister, user: User = Depends(get_current_user)):
    is_author = user.role in (UserRole.SYSTEM_ADMIN, UserRole.TEACHER)
    if payload.media_type != MediaType.AUDIO and not is_author:
        raise HTTPException(status_code=403, detail="Not allowed to register this media type")
    await media_asset_service.validate_object_key_access(
        payload.object_key, user.id, is_author if not payload.object_key.startswith("sessions/") else user.role == UserRole.SYSTEM_ADMIN
    )
    return await media_asset_service.register(payload)


@router.get("/assets/{asset_id}/view-url")
async def asset_view_url(asset_id: PydanticObjectId, user: User = Depends(get_current_user)):
    return {
        "view_url": await media_asset_service.view_url(asset_id, user.id, user.role == UserRole.SYSTEM_ADMIN)
    }


@router.get("/assets/{asset_id}", dependencies=[Depends(author_role)])
async def author_asset_detail(asset_id: PydanticObjectId):
    asset = await media_asset_service.helper.get_by_id(asset_id)
    if not asset or asset.object_key.startswith("sessions/"):
        raise HTTPException(status_code=404, detail="Không tìm thấy tài nguyên authoring.")
    preview_key = asset.preview_object_key or (asset.object_key if asset.media_type == MediaType.IMAGE else None)
    preview_url = await media_asset_service.generate_view_url(preview_key) if preview_key else ""
    return {"id": str(asset.id), "original_filename": asset.original_filename, "media_type": asset.media_type,
        "mime_type": asset.mime_type, "size_bytes": asset.size_bytes, "preview_url": preview_url}
