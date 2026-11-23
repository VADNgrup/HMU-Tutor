from models.learning_irt import ContentStatus
from fastapi import APIRouter, Depends, Query, Response
from core.dependencies import get_current_user, require_role
from models.user import User, UserRole
from schemas.training.competency_framework import (
    CompetencyFrameworkCreateRequest, CompetencyFrameworkReplaceRequest,
    CompetencyFrameworkDetailResponse, CompetencyFrameworkListResponse,
)
from services.training import competency_framework_service as service

admin = require_role(UserRole.SYSTEM_ADMIN)
router = APIRouter(prefix="/api/v1/training/competency-frameworks", tags=["Training CompetencyFramework"], dependencies=[Depends(get_current_user)])

@router.post("/", response_model=CompetencyFrameworkDetailResponse, status_code=201)
async def create(request: CompetencyFrameworkCreateRequest, current_user: User = Depends(admin)):
    return await service.create(request, str(current_user.id))

@router.get("", response_model=CompetencyFrameworkListResponse)
async def list(q: str | None = None, 
            major_specialty: str | None = None,
            status: ContentStatus | None = None,
            offset: int = Query(0, ge=0),
            limit: int = Query(20, ge=1, le=100)
        ):
    items, total = await service.list(q=q, major_specialty=major_specialty, status=status, offset=offset, limit=limit)
    return {"items": items, "total": total, "offset": offset, "limit": limit}

@router.get("/{document_id}", response_model=CompetencyFrameworkDetailResponse)
async def get_by_id(document_id: str):
    return await service.get_by_id(document_id)

@router.put("/{document_id}", response_model=CompetencyFrameworkDetailResponse, dependencies=[Depends(admin)])
async def replace(document_id: str, request: CompetencyFrameworkReplaceRequest):
    return await service.replace(document_id, request)

@router.delete("/{document_id}", status_code=204, dependencies=[Depends(admin)])
async def delete(document_id: str):
    await service.delete(document_id)
    return Response(status_code=204)
