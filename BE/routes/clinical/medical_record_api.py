from fastapi import APIRouter, Depends, HTTPException, Query, Response
from core.dependencies import get_current_user, require_role
from models.user import User, UserRole
from schemas.clinical.medical_record import (
    MRCreateRequest, MRReplaceRequest, MRStatusUpdateRequest,
    MRAdminDetailResponse, MRListResponse,
)
from services.clinical import medical_record_service as service
from services.clinical.errors import ClinicalAssessmentError
from .common import clinical_http_error

router = APIRouter(prefix="/api/v1/clinical/medical-records", tags=["Medical Records"])

async def require_record_list_access(current_user: User = Depends(get_current_user)):
    if current_user.role not in {UserRole.RESIDENT, UserRole.TEACHER, UserRole.SYSTEM_ADMIN}:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    return current_user

@router.post("/", response_model=MRAdminDetailResponse, status_code=201)
async def create(request: MRCreateRequest, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        document = await service.create(request, str(current_user.id))
        return document.model_dump(mode="json")
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

@router.get("/", response_model=MRListResponse)
async def list(
    q: str | None = None,
    specialty: str | None = None,
    difficulty_level: str | None = None,
    is_active: bool | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(require_record_list_access),
):
    items, total = await service.list(
        q=q, specialty=specialty, difficulty_level=difficulty_level,
        is_active=is_active, offset=offset, limit=limit,
    )
    return {"items": items, "total": total, "offset": offset, "limit": limit}

@router.get("/{record_id}", response_model=MRAdminDetailResponse)
async def get_by_id(record_id: str, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        document = await service.get_by_id(record_id)
        return document.model_dump(mode="json")
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

@router.put("/{record_id}", response_model=MRAdminDetailResponse)
async def replace(record_id: str, request: MRReplaceRequest, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        document = await service.replace(record_id, request)
        return document.model_dump(mode="json")
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

@router.patch("/{record_id}/status", response_model=MRAdminDetailResponse)
async def set_active(record_id: str, request: MRStatusUpdateRequest, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        document = await service.set_active(record_id, request.is_active)
        return document.model_dump(mode="json")
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

@router.delete("/{record_id}", status_code=204)
async def delete(record_id: str, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        await service.delete(record_id)
        return Response(status_code=204)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

