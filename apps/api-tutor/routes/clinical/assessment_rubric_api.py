from fastapi import APIRouter, Depends, Query, Response
from core.dependencies import require_role
from models.user import User, UserRole
from models.clinical.enums import AssessmentType
from schemas.clinical.assessment_rubric import (
    CARubricCreateRequest, CARubricReplaceRequest, CARubricStatusUpdateRequest,
    CARubricDetailResponse, CARubricListResponse,
)
from services.clinical import assessment_rubric_service as service
from services.clinical.errors import ClinicalAssessmentError
from schemas.tutor.learning_irt import IRTItemConfigRequest, ContentStatusRequest, CopyVersionRequest
from services.learning import irt_config_service
from .common import clinical_http_error

router = APIRouter(prefix="/api/v1/clinical/assessment-rubrics", tags=["Assessment Rubrics"])

@router.post("/", response_model=CARubricDetailResponse, status_code=201)
async def create(request: CARubricCreateRequest, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        document = await service.create(request, str(current_user.id))
        return document.model_dump(mode="json")
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

@router.get("/", response_model=CARubricListResponse)
async def list(
    q: str | None = None,
    assessment_type: AssessmentType | None = None,
    is_active: bool | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(require_role(UserRole.TEACHER)),
):
    items, total = await service.list(
        q=q, assessment_type=assessment_type,
        is_active=is_active, offset=offset, limit=limit,
    )
    return {"items": items, "total": total, "offset": offset, "limit": limit}

@router.get("/{rubric_id}", response_model=CARubricDetailResponse)
async def get_by_id(rubric_id: str, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        document = await service.get_by_id(rubric_id)
        return document.model_dump(mode="json")
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

@router.put("/{rubric_id}", response_model=CARubricDetailResponse)
async def replace(rubric_id: str, request: CARubricReplaceRequest, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        document = await service.replace(rubric_id, request)
        return document.model_dump(mode="json")
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error

@router.patch("/{rubric_id}/active", response_model=CARubricDetailResponse)
async def set_active(rubric_id: str, request: CARubricStatusUpdateRequest, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        document = await service.set_active(rubric_id, request.is_active)
        return document.model_dump(mode="json")
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.patch("/{rubric_id}/criterias/{criterion_code}/irt")
async def configure_criterion_irt(rubric_id: str, criterion_code: str, request: IRTItemConfigRequest,
                                current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))):
    return await irt_config_service.configure("criterion", rubric_id, request, node_code=criterion_code)


@router.patch("/{rubric_id}/status", response_model=CARubricDetailResponse)
async def set_status(rubric_id: str, request: ContentStatusRequest,
                     current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))):
    return await irt_config_service.set_status("rubric", rubric_id, request.status)


@router.post("/{rubric_id}/copy-version", response_model=CARubricDetailResponse, status_code=201)
async def copy_version(rubric_id: str, request: CopyVersionRequest,
                       current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))):
    return await irt_config_service.copy_version("rubric", rubric_id, request)

@router.delete("/{rubric_id}", status_code=204)
async def delete(rubric_id: str, current_user: User = Depends(require_role(UserRole.TEACHER))):
    try:
        await service.delete(rubric_id)
        return Response(status_code=204)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error
