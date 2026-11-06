from beanie import PydanticObjectId
from fastapi import APIRouter, Body, Depends, HTTPException

from auth.current_user import get_current_user
from models.enums import MediaType, UserRole
from models.user import User
from schemas.media_asset import MediaAssetRegister, PresignedUploadUrlRequest
from service.media.media_service import MediaAssetService

router = APIRouter()
media_asset_service = MediaAssetService()


@router.post("/files/presigned-upload-url")
async def get_presigned_upload_url(
    payload: PresignedUploadUrlRequest = Body(...), user: User = Depends(get_current_user)
):
    if payload.media_type != MediaType.AUDIO and user.role != UserRole.SYSTEM_ADMIN:
        raise HTTPException(status_code=403, detail="Not allowed to upload this media type")
    if user.role != UserRole.SYSTEM_ADMIN and payload.category != "session_audio":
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
    if payload.media_type != MediaType.AUDIO and user.role != UserRole.SYSTEM_ADMIN:
        raise HTTPException(status_code=403, detail="Not allowed to register this media type")
    await media_asset_service.validate_object_key_access(
        payload.object_key, user.id, user.role == UserRole.SYSTEM_ADMIN
    )
    return await media_asset_service.register(payload)


@router.get("/assets/{asset_id}/view-url")
async def asset_view_url(asset_id: PydanticObjectId, user: User = Depends(get_current_user)):
    return {
        "view_url": await media_asset_service.view_url(asset_id, user.id, user.role == UserRole.SYSTEM_ADMIN)
    }
