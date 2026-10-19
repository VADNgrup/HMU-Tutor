from fastapi import APIRouter, Depends, Query, Response
from core.dependencies import require_role
from models.user import User, UserRole
from schemas.clinical.guideline import (
    GuidelineCreateRequest, GuidelineReplaceRequest, GuidelineStatusUpdateRequest,
    GuidelineDetailResponse, GuidelineListResponse, GuidelineStatus,
    GuidelineCopyRevisionResponse,
)
from services.clinical import guideline_service as service
from services.clinical.errors import ClinicalAssessmentError
from .common import clinical_http_error

admin = require_role(UserRole.SYSTEM_ADMIN)
router = APIRouter(
    prefix="/api/v1/clinical/guidelines", tags=["Clinical Guidelines"],
    dependencies=[Depends(admin)],
)


@router.post("/", response_model=GuidelineDetailResponse, status_code=201)
async def create(request: GuidelineCreateRequest, current_user: User = Depends(admin)):
    try:
        return await service.create(request, str(current_user.id))
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.get("/", response_model=GuidelineListResponse)
async def list(q: str | None = None, specialty: str | None = None,
               status: GuidelineStatus | None = None,
               offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100)):
    items, total = await service.list(q=q, specialty=specialty, status=status, offset=offset, limit=limit)
    return {"items": items, "total": total, "offset": offset, "limit": limit}


@router.get("/{guideline_id}", response_model=GuidelineDetailResponse)
async def get_by_id(guideline_id: str):
    try:
        return await service.get_by_id(guideline_id)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.put("/{guideline_id}", response_model=GuidelineDetailResponse)
async def replace(guideline_id: str, request: GuidelineReplaceRequest):
    try:
        return await service.replace(guideline_id, request)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.post(
    "/{guideline_id}/copy-revision", response_model=GuidelineCopyRevisionResponse,
    status_code=201,
    summary="Copy guideline content into a new draft revision",
    description="Keeps the source code and content, assigns the highest existing revision + 1, "
                "and resets approval metadata. Existing references continue to use the source revision. "
                "Returns 409 if a concurrent request creates the same revision; retry the request.",
)
async def copy_revision(guideline_id: str, current_user: User = Depends(admin)):
    try:
        document = await service.copy_revision(guideline_id, str(current_user.id))
        return {
            "guideline": document,
            "message": (
                f"Đã sao chép thành revision {document.revision} ở trạng thái DRAFT. "
                f"Chỉnh nội dung bằng PUT /api/v1/clinical/guidelines/{document.id}, "
                "sau đó công bố bằng PATCH /status. Bản gốc và các tham chiếu hiện tại được giữ nguyên."
            ),
        }
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.patch("/{guideline_id}/status", response_model=GuidelineDetailResponse)
async def set_status(guideline_id: str, request: GuidelineStatusUpdateRequest,
                     current_user: User = Depends(admin)):
    try:
        return await service.set_status(guideline_id, request.status, str(current_user.id))
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.delete("/{guideline_id}", status_code=204)
async def delete(guideline_id: str):
    try:
        await service.delete(guideline_id)
        return Response(status_code=204)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error
