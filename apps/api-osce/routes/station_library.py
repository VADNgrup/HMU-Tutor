from typing import Optional

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel

from auth.current_user import require_role
from models.enums import UserRole, StationType, RecordStatus
from service.station_library_service import StationLibraryService

router = APIRouter()
admin_role = require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER)
service = StationLibraryService()


class LibraryAssetUpdateRequest(BaseModel):
    title: Optional[str] = None
    specialty: Optional[str] = None
    folder_label: Optional[str] = None
    author: Optional[str] = None
    license: Optional[str] = None
    attribution: Optional[str] = None
    source_url: Optional[str] = None


@router.get("/stations")
async def list_station_catalog(
    specialty_code: Optional[str] = None,
    bank_ids: Optional[list[PydanticObjectId]] = Query(None),
    station_ids: Optional[list[PydanticObjectId]] = Query(None, max_length=50),
    station_type: Optional[StationType] = None,
    status: Optional[RecordStatus] = None,
    q: str = "", page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
    eligible_only: bool = False, user=Depends(admin_role),
):
    return await service.list_stations(specialty_code=specialty_code, bank_ids=bank_ids,
        station_ids=station_ids, station_type=station_type, status_filter=status, q=q, page=page, page_size=page_size, eligible_only=eligible_only)


@router.get("/stations/{station_type}/{station_id}/preview")
async def preview_station_content(station_type: StationType, station_id: PydanticObjectId, user=Depends(admin_role)):
    return await service.preview_content(station_type, station_id)


@router.get("/assets")
async def list_library_assets(
    specialty: Optional[str] = Query(None),
    media_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    user=Depends(admin_role),
):
    items = await service.list_assets(specialty=specialty, media_type=media_type, search=search)
    return {"items": items, "total": len(items)}


@router.post("/assets", status_code=status.HTTP_201_CREATED)
async def upload_library_asset(
    file: UploadFile = File(...),
    thumbnail: Optional[UploadFile] = File(None),
    title: str = Form(...),
    specialty: str = Form("Dùng chung"),
    folder_label: str = Form(""),
    author: str = Form(""),
    license: str = Form(""),
    attribution: str = Form(""),
    source_url: Optional[str] = Form(None),
    user=Depends(admin_role),
):
    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Thiếu tên tệp tải lên")
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tệp tải lên rỗng")

    thumb_bytes: Optional[bytes] = None
    thumb_name: Optional[str] = None
    if thumbnail and thumbnail.filename:
        thumb_bytes = await thumbnail.read()
        if thumb_bytes:
            thumb_name = thumbnail.filename

    return await service.upload_asset(
        filename=file.filename,
        raw_bytes=raw_bytes,
        title=title,
        specialty=specialty,
        folder_label=folder_label,
        author=author,
        license_name=license,
        attribution=attribution,
        source_url=source_url,
        thumbnail_filename=thumb_name,
        thumbnail_bytes=thumb_bytes,
    )


@router.patch("/assets/{asset_id}")
async def update_library_asset(
    asset_id: str,
    payload: LibraryAssetUpdateRequest,
    user=Depends(admin_role),
):
    try:
        oid = PydanticObjectId(asset_id)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã tài nguyên không hợp lệ")
    return await service.update_asset(
        oid,
        title=payload.title,
        specialty=payload.specialty,
        folder_label=payload.folder_label,
        author=payload.author,
        license_name=payload.license,
        attribution=payload.attribution,
        source_url=payload.source_url,
    )


@router.delete("/assets/{asset_id}")
async def delete_library_asset(
    asset_id: str,
    user=Depends(admin_role),
):
    try:
        oid = PydanticObjectId(asset_id)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã tài nguyên không hợp lệ")
    return await service.delete_asset(oid)
