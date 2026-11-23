from fastapi import APIRouter, Depends, Query, Response
from core.dependencies import get_current_user, require_role
from models.user import User, UserRole
from schemas.clinical.case_minicex_config import (
    CaseMiniCEXConfigCreateRequest, CaseMiniCEXConfigReplaceRequest, CaseMiniCEXConfigStatusRequest,
    CaseMiniCEXConfigResponse, CaseMiniCEXConfigListResponse, ConfigStatus,
)
from services.clinical import case_minicex_config_service as service
from schemas.tutor.learning_irt import IRTItemConfigRequest
from services.learning import irt_config_service
from services.clinical.errors import ClinicalAssessmentError
from .common import clinical_http_error

admin = require_role(UserRole.SYSTEM_ADMIN)
router = APIRouter(prefix="/api/v1/clinical/case-minicex-configs", tags=["Mini-CEX Case Config"])


@router.post("/", response_model=CaseMiniCEXConfigResponse, status_code=201)
async def create(request: CaseMiniCEXConfigCreateRequest, user: User = Depends(admin)):
    try:
        return await service.create(request, str(user.id))
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.get("", response_model=CaseMiniCEXConfigListResponse)
async def list(latest_only: bool = False, q: str | None = None, medical_record_id: str | None = None, status: ConfigStatus | None = None,
               offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
               user: User = Depends(get_current_user)):
    try:
        items, total = await service.list(q=q, medical_record_id=medical_record_id, status=status, offset=offset, limit=limit,
            latest_only=latest_only or user.role in {UserRole.STUDENT, UserRole.RESIDENT},
            specialty_code=(user.specialty_code or "") if latest_only or user.role in {UserRole.STUDENT, UserRole.RESIDENT} else None)
        return {"items": items, "total": total, "offset": offset, "limit": limit}
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.get("/{config_id}", response_model=CaseMiniCEXConfigResponse)
async def get_by_id(config_id: str, user: User = Depends(get_current_user)):
    try:
        return await service.get_by_id(config_id)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.put("/{config_id}", response_model=CaseMiniCEXConfigResponse)
async def replace(config_id: str, request: CaseMiniCEXConfigReplaceRequest, user: User = Depends(admin)):
    try:
        return await service.replace(config_id, request)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.patch("/{config_id}/observations/{observation_code}/irt")
async def configure_observation_irt(config_id: str, observation_code: str, request: IRTItemConfigRequest, user: User = Depends(admin)):
    return await irt_config_service.configure("minicex_observation", config_id, request, node_code=observation_code)


@router.patch("/{config_id}/status", response_model=CaseMiniCEXConfigResponse)
async def set_status(config_id: str, request: CaseMiniCEXConfigStatusRequest, user: User = Depends(admin)):
    try:
        return await service.set_status(config_id, request.status, str(user.id))
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.post("/{config_id}/copy-version", response_model=CaseMiniCEXConfigResponse, status_code=201)
async def copy_version(config_id: str, user: User = Depends(admin)):
    try:
        return await service.copy_version(config_id, str(user.id))
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error


@router.delete("/{config_id}", status_code=204)
async def delete(config_id: str, user: User = Depends(admin)):
    try:
        await service.delete(config_id)
        return Response(status_code=204)
    except ClinicalAssessmentError as error:
        raise clinical_http_error(error) from error
