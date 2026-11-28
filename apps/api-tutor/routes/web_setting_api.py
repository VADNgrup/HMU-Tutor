from fastapi import APIRouter, Depends, HTTPException, status
from core.dependencies import require_role, get_current_user
from models.user import User, UserRole
from schemas.web_setting import WebSettingCreateOrUpdate, WebSettingResponse
from services import web_setting_service

admin_router = APIRouter(
    prefix="/api/v1/admin/webcfg",
    tags=["Admin Web Configuration"],
    dependencies=[Depends(require_role(UserRole.SYSTEM_ADMIN))],
)

public_router = APIRouter(
    prefix="/api/v1/webcfg",
    tags=["Web Configuration"],
)

@admin_router.get("/settings", response_model=list[WebSettingResponse])
async def list_admin_settings():
    settings = await web_setting_service.get_all_settings()
    return [
        WebSettingResponse(
            name=s.name,
            config=s.config,
            schema=s.schema,
            updated_at=s.updated_at,
            updated_by=s.updated_by,
        )
        for s in settings
    ]

@admin_router.post("/settings", response_model=WebSettingResponse)
async def upsert_admin_setting(
    payload: WebSettingCreateOrUpdate,
    user: User = Depends(get_current_user),
):
    setting = await web_setting_service.upsert_setting(
        name=payload.name,
        config=payload.config,
        schema=payload.schema,
        user_id=str(user.id),
    )
    return WebSettingResponse(
        name=setting.name,
        config=setting.config,
        schema=setting.schema,
        updated_at=setting.updated_at,
        updated_by=setting.updated_by,
    )

@admin_router.delete("/settings/{name}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_admin_setting(name: str):
    deleted = await web_setting_service.delete_setting(name)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy cấu hình")

@public_router.get("/settings/{name}")
async def get_public_setting(name: str):
    return await web_setting_service.get_setting(name)
