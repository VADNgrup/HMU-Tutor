import os
import tempfile
from datetime import timedelta
from typing import Optional, List

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import JSONResponse

from auth.current_user import get_current_user, require_role
from config.config import Settings
from core.minio_client import MinioClient
from models.clinical_3d_station import Clinical3DStation
from models.enums import RecordStatus, UserRole
from models.media_asset import MediaAsset
from schemas.clinical_3d_station import (
    StationAdminItemView,
    StationAdminListResponse,
    StationPreviewResponse,
    StationPreviewSocketItem,
    StationPreviewToolItem,
    StationStatusUpdateRequest,
    StationUploadResponse,
)
from service.simulation_3d.ingestion.importer import StationIngestionImporter
from service.simulation_3d.ingestion.validator import StationIngestionValidator

router = APIRouter(prefix="/clinical-3d-stations", tags=["Clinical 3D Station Admin"])
admin_role = require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER)


@router.post("/upload-package", response_model=StationUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_station_package(
    file: UploadFile = File(...),
    station_bank_id: Optional[str] = Form(None),
    user=Depends(admin_role),
):
    if not file.filename or not file.filename.lower().endswith(".zip"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tệp tải lên bắt buộc phải có định dạng .zip",
        )

    bank_oid: Optional[PydanticObjectId] = None
    if station_bank_id:
        try:
            bank_oid = PydanticObjectId(station_bank_id)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mã ngân hàng đề thi station_bank_id không hợp lệ",
            )

    with tempfile.TemporaryDirectory() as temp_dir:
        try:
            extracted_path = StationIngestionValidator.extract_zip_safely(file.file, temp_dir)
        except Exception as e:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={
                    "success": False,
                    "error_code": "INGESTION_EXTRACTION_FAILED",
                    "message": "Không thể giải nén tệp zip",
                    "details": [str(e)],
                },
            )

        validation_result = StationIngestionValidator.validate_package(extracted_path)
        if not validation_result.is_valid:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={
                    "success": False,
                    "error_code": "INGESTION_VALIDATION_FAILED",
                    "message": "Gói trạm thi không vượt qua kiểm tra tính hợp lệ",
                    "details": validation_result.errors,
                },
            )

        importer = StationIngestionImporter()
        import_result = await importer.import_package(
            validation_result=validation_result,
            station_bank_id=bank_oid,
            created_by=user.id if hasattr(user, "id") else None,
        )

        if not import_result.success:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={
                    "success": False,
                    "error_code": "INGESTION_IMPORT_FAILED",
                    "message": "Quá trình đồng bộ trạm thi vào hệ thống thất bại",
                    "details": import_result.errors,
                },
            )

        return StationUploadResponse(
            success=True,
            station_id=import_result.station_id,
            station_code=import_result.station_code,
            title=import_result.title,
            specialty=import_result.specialty,
            time_limit=import_result.time_limit,
            landmarks_detected=import_result.landmarks_detected,
            asset_count=import_result.asset_count,
            total_size_bytes=import_result.total_size_bytes,
            preview_url=import_result.preview_url,
            status=import_result.status,
        )


@router.get("", response_model=StationAdminListResponse)
async def list_stations_for_admin(
    specialty: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    user=Depends(admin_role),
):
    query: dict = {"status": {"$ne": RecordStatus.DELETED}}
    if specialty:
        query["specialty"] = specialty
    if status:
        query["status"] = status

    total = await Clinical3DStation.find(query).count()
    skip = (page - 1) * limit
    stations = await Clinical3DStation.find(query).sort("-created_at").skip(skip).limit(limit).to_list()

    items: List[StationAdminItemView] = []
    for s in stations:
        landmarks = [sock.socket_id for sock in s.sockets]
        has_preview = bool(s.bundle_entry_asset_id or s.bundle_prefix)
        items.append(
            StationAdminItemView(
                id=str(s.id),
                station_code=s.station_code or "",
                title=s.title,
                specialty=s.specialty,
                time_limit=s.time_limit,
                landmark_count=len(landmarks),
                landmarks=landmarks,
                status=s.status.value,
                has_preview=has_preview,
                created_at=s.created_at,
            )
        )

    return StationAdminListResponse(
        total=total,
        page=page,
        limit=limit,
        items=items,
    )


@router.get("/{station_id}/preview-url", response_model=StationPreviewResponse)
async def get_station_preview_url(
    station_id: str,
    user=Depends(admin_role),
):
    try:
        oid = PydanticObjectId(station_id)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã trạm không hợp lệ")

    station = await Clinical3DStation.get(oid)
    if not station or station.status == RecordStatus.DELETED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy trạm thi")

    settings = Settings()
    endpoint = settings.MINIO_ENDPOINT or "localhost:33041"
    root_user = settings.MINIO_ROOT_USER or "admin"
    root_pwd = settings.MINIO_ROOT_PASSWORD or "httt@2026"
    bucket = settings.MINIO_BUCKET or "osce-media"

    minio_client = MinioClient(
        endpoint=endpoint,
        access_key=root_user,
        secret_key=root_pwd,
        bucket_name=bucket,
        secure=False,
    )

    object_key = ""
    if station.bundle_entry_asset_id:
        asset = await MediaAsset.get(station.bundle_entry_asset_id)
        if asset:
            object_key = asset.object_key

    if not object_key:
        code = station.station_code or str(station.id)
        object_key = f"stations/{code}/dist/index.html"
        if not minio_client.file_exists(object_key, bucket_name=bucket):
            object_key = f"stations/{code}/index.html"

    try:
        preview_url = minio_client.presigned_get_url(
            filename=object_key,
            bucket_name=bucket,
            expires=timedelta(hours=1),
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi khi sinh presigned preview URL: {str(e)}",
        )

    preview_sockets = [
        StationPreviewSocketItem(
            socket_id=s.socket_id,
            name=getattr(s, "label", getattr(s, "name", s.socket_id)),
            label=getattr(s, "label", getattr(s, "name", s.socket_id)),
            interaction_type=s.interaction_type.value if hasattr(s.interaction_type, "value") else str(s.interaction_type or "PROXIMITY"),
            tolerance_radius_m=s.tolerance_radius_m,
            required_duration_seconds=s.required_duration_seconds,
        )
        for s in (station.sockets or [])
    ]
    preview_tools = [
        StationPreviewToolItem(
            tool_id=getattr(t, "tool_id", getattr(t, "id", "")),
            name=t.name,
            interaction_type=t.interaction_type.value if hasattr(t.interaction_type, "value") else (str(t.interaction_type) if t.interaction_type else None),
        )
        for t in (station.tools or [])
    ]
    landmarks = [s.socket_id for s in (station.sockets or [])]

    return StationPreviewResponse(
        station_id=station_id,
        preview_url=preview_url,
        expires_in_seconds=3600,
        station_code=station.station_code or "",
        title=station.title,
        specialty=station.specialty or "",
        time_limit=station.time_limit or 300,
        landmarks=landmarks,
        sockets=preview_sockets,
        tools=preview_tools,
    )


@router.patch("/{station_id}/status")
async def update_station_status(
    station_id: str,
    payload: StationStatusUpdateRequest,
    user=Depends(admin_role),
):
    try:
        oid = PydanticObjectId(station_id)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã trạm không hợp lệ")

    station = await Clinical3DStation.get(oid)
    if not station or station.status == RecordStatus.DELETED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy trạm thi")

    target_status = payload.status.upper()
    if target_status not in [RecordStatus.ACTIVE.value, RecordStatus.INACTIVE.value]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Trạng thái không hợp lệ")

    station.status = RecordStatus(target_status)
    await station.save()

    return {
        "success": True,
        "station_id": station_id,
        "status": station.status.value,
    }
