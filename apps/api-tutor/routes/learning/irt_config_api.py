from typing import Literal
from fastapi import APIRouter, Depends
from core.dependencies import require_role
from models.user import UserRole
from schemas.tutor.learning_irt import IRTConfigRequest, ContentStatusRequest, CopyVersionRequest
from services.learning import irt_config_service as service

router = APIRouter(prefix="/api/v1/admin/training-tree", tags=["Training tree"], dependencies=[Depends(require_role(UserRole.SYSTEM_ADMIN))])

@router.get("/frameworks/{framework_id}/tree")
async def get_tree(framework_id: str):
    return await service.get_tree(framework_id)

@router.put("/{kind}/{document_id}")
async def configure(kind: Literal["framework", "domain", "competency", "topic"], document_id: str, request: IRTConfigRequest):
    return await service.configure(kind, document_id, request)


@router.patch("/{kind}/{document_id}/status")
async def set_status(kind: Literal["framework", "topic"], document_id: str, request: ContentStatusRequest):
    document = await service.set_status(kind, document_id, request.status)
    return document.model_dump(mode="json")


@router.post("/{kind}/{document_id}/copy-version", status_code=201)
async def copy_version(kind: Literal["framework", "topic"], document_id: str, request: CopyVersionRequest):
    document = await service.copy_version(kind, document_id, request)
    return document.model_dump(mode="json")
