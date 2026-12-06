import io
import os
import tempfile
import uuid
from datetime import datetime, timedelta
from typing import Optional, List, Tuple

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import JSONResponse

from auth.current_user import require_role
from models.clinical_3d_station import Clinical3DStation, ReasoningQuestionItem, TemplateConfig
from models.enums import AssetScope, MediaType, RecordStatus, StationRuntimeMode, StationType, UserRole
from models.media_asset import MediaAsset
from models.station_bank import StationBank
from schemas.clinical_3d_station import (
    StationAdminItemView,
    StationAdminListResponse,
    StationAssetUploadResponse,
    StationPreviewResponse,
    StationPreviewSocketItem,
    StationPreviewToolItem,
    StationStatusUpdateRequest,
    StationUploadResponse,
    TemplateStationUpsertRequest,
)
from service.crud.clinical_3d_station_service import Clinical3DStationService
from service.crud.station_bank_service import StationBankService
from service.simulation_3d.ingestion.importer import StationIngestionImporter
from service.simulation_3d.ingestion.validator import StationIngestionValidator
from service.station_library_service import (
    build_osce_minio_client,
    infer_media_type,
    sanitize_filename,
    StationLibraryService,
    validate_safe_svg,
    validate_upload_size,
)

router = APIRouter(prefix="/clinical-3d-stations", tags=["Clinical 3D Station Admin"])
admin_role = require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER)


async def _classify_template_assets(
    cfg: TemplateConfig,
) -> Tuple[List[PydanticObjectId], List[PydanticObjectId]]:
    ref_ids: List[PydanticObjectId] = []
    owned_ids: List[PydanticObjectId] = []
    for asset_oid in [cfg.visual_asset_id, cfg.audio_asset_id]:
        if not asset_oid:
            continue
        asset = await MediaAsset.get(asset_oid)
        if not asset:
            continue
        if asset.scope == AssetScope.SHARED_LIBRARY:
            if asset.id not in ref_ids:
                ref_ids.append(asset.id)
        else:
            if asset.id not in owned_ids:
                owned_ids.append(asset.id)
    return ref_ids, owned_ids


def _build_reasoning_items(raw_questions) -> List[ReasoningQuestionItem]:
    items: List[ReasoningQuestionItem] = []
    for q in raw_questions:
        q_oid: Optional[PydanticObjectId] = None
        if q.id:
            try:
                q_oid = PydanticObjectId(q.id)
            except Exception:
                q_oid = None
        kwargs = dict(
            question_content=q.question_content,
            accepted_keywords=q.accepted_keywords,
            rubric_criteria=q.rubric_criteria,
            max_score=q.max_score,
        )
        if q_oid:
            kwargs["id"] = q_oid
        items.append(ReasoningQuestionItem(**kwargs))
    return items


@router.post("/upload-asset", response_model=StationAssetUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_station_asset(
    file: UploadFile = File(...),
    thumbnail: Optional[UploadFile] = File(None),
    station_code: str = Form(""),
    user=Depends(admin_role),
):
    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Thiếu tên tệp tải lên")
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tệp tải lên rỗng")

    media_type, mime_type = infer_media_type(file.filename)
    validate_upload_size(media_type, len(raw_bytes))
    if mime_type == "image/svg+xml":
        validate_safe_svg(raw_bytes)
    safe_name = sanitize_filename(file.filename)
    clean_code = sanitize_filename(station_code) if station_code.strip() else f"STUDIO-{uuid.uuid4().hex[:8].upper()}"
    upload_prefix = uuid.uuid4().hex[:10]
    object_key = f"stations/{clean_code}/uploads/{upload_prefix}_{safe_name}"

    minio_client = build_osce_minio_client()
    if not minio_client.bucket_exists(minio_client.bucket_name):
        minio_client.client.make_bucket(minio_client.bucket_name)

    minio_client.upload(
        object_key,
        io.BytesIO(raw_bytes),
        length=len(raw_bytes),
        content_type=mime_type,
    )

    preview_object_key: Optional[str] = None
    if thumbnail and thumbnail.filename:
        thumb_bytes = await thumbnail.read()
        if thumb_bytes:
            thumb_ext = os.path.splitext(thumbnail.filename)[1].lower()
            thumb_mime_map = {
                ".png": "image/png",
                ".jpg": "image/jpeg",
                ".jpeg": "image/jpeg",
                ".webp": "image/webp",
            }
            thumb_mime = thumb_mime_map.get(thumb_ext)
            if thumb_mime:
                preview_object_key = f"stations/{clean_code}/uploads/{upload_prefix}_preview{thumb_ext}"
                minio_client.upload(
                    preview_object_key,
                    io.BytesIO(thumb_bytes),
                    length=len(thumb_bytes),
                    content_type=thumb_mime,
                )

    asset = MediaAsset(
        media_type=media_type,
        scope=AssetScope.STATION_OWNED,
        object_key=object_key,
        original_filename=safe_name,
        mime_type=mime_type,
        size_bytes=len(raw_bytes),
        owner_station_code=clean_code,
        preview_object_key=preview_object_key,
    )
    await asset.insert()

    preview_url = minio_client.presigned_get_url(
        object_key,
        expires=timedelta(hours=1),
        response_headers={"response-cache-control": "public, max-age=31536000, immutable"},
    )
    return StationAssetUploadResponse(
        success=True,
        asset_id=str(asset.id),
        media_type=media_type.value,
        original_filename=safe_name,
        preview_url=preview_url,
        size_bytes=len(raw_bytes),
    )


@router.post("/template", status_code=status.HTTP_201_CREATED)
async def create_template_station(
    payload: TemplateStationUpsertRequest,
    user=Depends(admin_role),
):
    try:
        bank_oid = PydanticObjectId(payload.station_bank_id)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã ngân hàng đề thi không hợp lệ")

    bank = await StationBank.get(bank_oid)
    if not bank:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy ngân hàng đề thi")

    specialty = await StationBankService.check_bank_specialty(bank)

    code = (payload.station_code or "").strip() or f"STUDIO-{uuid.uuid4().hex[:8].upper()}"
    existing = await Clinical3DStation.find_one(
        {"station_code": code, "status": {"$ne": RecordStatus.DELETED}}
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Mã trạm {code} đã tồn tại")

    ref_ids, owned_ids = await _classify_template_assets(payload.template_config)
    for asset_oid in owned_ids:
        asset = await MediaAsset.get(asset_oid)
        if asset:
            asset.owner_station_code = code
            await asset.save()

    target_status = RecordStatus.INACTIVE
    if payload.status and payload.status.upper() in (RecordStatus.ACTIVE.value, RecordStatus.INACTIVE.value):
        target_status = RecordStatus(payload.status.upper())

    station = Clinical3DStation(
        station_bank_id=bank_oid,
        status=target_status,
        runtime_mode=StationRuntimeMode.DECLARATIVE_TEMPLATE,
        station_code=code,
        title=payload.title.strip(),
        specialty=specialty.name,
        time_limit=payload.time_limit,
        instruction=payload.instruction,
        template_config=payload.template_config,
        referenced_library_asset_ids=ref_ids,
        owned_asset_ids=owned_ids,
        reasoning_questions=_build_reasoning_items(payload.reasoning_questions),
        reviewer_name=payload.reviewer_name,
        reviewed_at=datetime.utcnow() if payload.reviewer_name else None,
        created_by=user.id if hasattr(user, "id") else None,
    )
    if target_status == RecordStatus.ACTIVE:
        await StationLibraryService().assert_ready(station, StationType.CLINICAL_3D)
    await station.insert()

    return {
        "success": True,
        "message": "Đã tạo trạm thi thành công.",
        "station_id": str(station.id),
        "station_code": station.station_code,
        "runtime_mode": station.runtime_mode.value,
        "status": station.status.value,
    }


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
    if not station_bank_id:
        raise HTTPException(status_code=422, detail="Chọn bank có chuyên ngành trước khi nhập gói ZIP.")
    if station_bank_id:
        try:
            bank_oid = PydanticObjectId(station_bank_id)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mã ngân hàng đề thi station_bank_id không hợp lệ",
            )

    bank = await StationBank.get(bank_oid)
    if not bank:
        raise HTTPException(status_code=404, detail="Không tìm thấy kho đích.")
    await StationBankService.check_bank_specialty(bank)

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
        try:
            import_result = await importer.import_package(
                validation_result=validation_result,
                station_bank_id=bank_oid,
                created_by=user.id if hasattr(user, "id") else None,
            )
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error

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

    visual_asset_ids = list({
        s.template_config.visual_asset_id
        for s in stations
        if s.runtime_mode == StationRuntimeMode.DECLARATIVE_TEMPLATE
        and s.template_config
        and s.template_config.visual_asset_id
    })
    asset_map = {}
    if visual_asset_ids:
        fetched_assets = await MediaAsset.find({"_id": {"$in": visual_asset_ids}}).to_list()
        asset_map = {str(a.id): a for a in fetched_assets}

    minio_client = None
    if asset_map:
        try:
            minio_client = build_osce_minio_client()
        except Exception:
            minio_client = None

    items: List[StationAdminItemView] = []
    for s in stations:
        interaction_type_val: Optional[str] = None
        media_mode_val: Optional[str] = None
        thumbnail_url_val: Optional[str] = None

        if s.runtime_mode == StationRuntimeMode.DECLARATIVE_TEMPLATE and s.template_config:
            cfg = s.template_config
            interaction_type_val = (
                cfg.interaction_type.value
                if hasattr(cfg.interaction_type, "value")
                else str(cfg.interaction_type)
            )
            media_mode_val = cfg.media_mode
            landmarks = [p.label for p in cfg.points] or [
                it.get("text", "") for it in cfg.sequence_items
            ] or [r.label for r in cfg.regions]
            has_preview = bool(cfg.visual_asset_id or cfg.audio_asset_id or cfg.sequence_items)
            if cfg.visual_asset_id and minio_client:
                visual_asset = asset_map.get(str(cfg.visual_asset_id))
                if visual_asset:
                    thumb_key = visual_asset.preview_object_key or (
                        visual_asset.object_key if visual_asset.media_type == MediaType.IMAGE else None
                    )
                    if thumb_key:
                        try:
                            thumbnail_url_val = minio_client.presigned_get_url(
                                thumb_key,
                                expires=timedelta(hours=1),
                                response_headers={"response-cache-control": "public, max-age=31536000, immutable"},
                            )
                        except Exception:
                            thumbnail_url_val = None
        else:
            landmarks = [sock.socket_id for sock in s.sockets]
            has_preview = bool(s.bundle_entry_asset_id or s.bundle_prefix)

        items.append(
            StationAdminItemView(
                id=str(s.id),
                station_code=s.station_code or "",
                title=s.title,
                specialty=s.specialty,
                time_limit=s.time_limit,
                runtime_mode=s.runtime_mode.value if hasattr(s.runtime_mode, "value") else str(s.runtime_mode),
                interaction_type=interaction_type_val,
                media_mode=media_mode_val,
                thumbnail_url=thumbnail_url_val,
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

    minio_client = build_osce_minio_client()
    bucket = minio_client.bucket_name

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

    if target_status == RecordStatus.ACTIVE.value:
        await StationLibraryService().assert_ready(station, StationType.CLINICAL_3D)
    station.status = RecordStatus(target_status)
    await station.save()

    return {
        "success": True,
        "station_id": station_id,
        "status": station.status.value,
    }


@router.get("/{station_id}/template")
async def get_template_station(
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
    if station.runtime_mode != StationRuntimeMode.DECLARATIVE_TEMPLATE or not station.template_config:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Trạm này không thuộc chế độ thiết kế trực quan")

    minio_client = build_osce_minio_client()
    visual_url = ""
    audio_url = ""
    cfg = station.template_config

    if cfg.visual_asset_id:
        v_asset = await MediaAsset.get(cfg.visual_asset_id)
        if v_asset:
            headers = {"response-cache-control": "public, max-age=31536000, immutable"}
            if v_asset.content_encoding == "br":
                headers["response-content-encoding"] = "br"
            try:
                visual_url = minio_client.presigned_get_url(
                    v_asset.object_key, expires=timedelta(hours=1), response_headers=headers
                )
            except Exception:
                visual_url = ""

    if cfg.audio_asset_id:
        a_asset = await MediaAsset.get(cfg.audio_asset_id)
        if a_asset:
            try:
                audio_url = minio_client.presigned_get_url(
                    a_asset.object_key,
                    expires=timedelta(hours=1),
                    response_headers={"response-cache-control": "public, max-age=31536000, immutable"},
                )
            except Exception:
                audio_url = ""

    return {
        "id": str(station.id),
        "station_bank_id": str(station.station_bank_id),
        "station_code": station.station_code or "",
        "title": station.title,
        "specialty": station.specialty,
        "time_limit": station.time_limit,
        "instruction": station.instruction or "",
        "status": station.status.value,
        "reviewer_name": station.reviewer_name,
        "visual_url": visual_url,
        "audio_url": audio_url,
        "template_config": cfg.model_dump(mode="json"),
        "reasoning_questions": [
            {
                "id": str(q.id),
                "question_content": q.question_content,
                "accepted_keywords": q.accepted_keywords,
                "rubric_criteria": q.rubric_criteria,
                "max_score": q.max_score,
            }
            for q in station.reasoning_questions
        ],
    }


@router.put("/{station_id}/template")
async def update_template_station(
    station_id: str,
    payload: TemplateStationUpsertRequest,
    user=Depends(admin_role),
):
    try:
        oid = PydanticObjectId(station_id)
        bank_oid = PydanticObjectId(payload.station_bank_id)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã định danh không hợp lệ")

    station = await Clinical3DStation.get(oid)
    if not station or station.status == RecordStatus.DELETED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy trạm thi")

    bank = await StationBank.get(bank_oid)
    if not bank:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy ngân hàng đề thi")

    specialty = await StationBankService.check_bank_specialty(
        bank, allow_unmapped=station.station_bank_id == bank_oid,
    )

    ref_ids, owned_ids = await _classify_template_assets(payload.template_config)
    station.station_bank_id = bank_oid
    station.title = payload.title.strip()
    station.specialty = specialty.name if specialty else station.specialty
    station.time_limit = payload.time_limit
    station.instruction = payload.instruction
    station.runtime_mode = StationRuntimeMode.DECLARATIVE_TEMPLATE
    station.template_config = payload.template_config
    station.referenced_library_asset_ids = ref_ids
    station.owned_asset_ids = owned_ids
    station.reasoning_questions = _build_reasoning_items(payload.reasoning_questions)
    if payload.reviewer_name is not None:
        station.reviewer_name = payload.reviewer_name
        station.reviewed_at = datetime.utcnow()
    if payload.status and payload.status.upper() in (RecordStatus.ACTIVE.value, RecordStatus.INACTIVE.value):
        station.status = RecordStatus(payload.status.upper())
    station.updated_at = datetime.utcnow()
    if station.status == RecordStatus.ACTIVE:
        await StationLibraryService().assert_ready(station, StationType.CLINICAL_3D)
    await station.save()

    return {
        "success": True,
        "message": "Đã cập nhật trạm thi thành công.",
        "station_id": str(station.id),
    }


@router.delete("/{station_id}")
async def delete_clinical_3d_station(
    station_id: str,
    user=Depends(admin_role),
):
    try:
        oid = PydanticObjectId(station_id)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mã trạm không hợp lệ")

    svc = Clinical3DStationService()
    return await svc.delete_station(oid, build_osce_minio_client())
