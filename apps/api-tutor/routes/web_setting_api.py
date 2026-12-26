from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from core.dependencies import require_role, get_current_user
from models.user import User, UserRole
from schemas.web_setting import WebSettingCreateOrUpdate, WebSettingResponse
from services import web_setting_service
from services.llm.dependencies import reset_llm_cache
import httpx
import time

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

class LLMTestConnectionRequest(BaseModel):
    provider: str = "OpenAI Compatible"
    model_name: str
    api_key: str
    base_url: str
    timeout_seconds: float = 30.0

class LLMTestConnectionResponse(BaseModel):
    success: bool
    latency_ms: int
    message: str
    response_sample: str | None = None

@admin_router.post("/test-llm-connection", response_model=LLMTestConnectionResponse)
async def test_llm_connection(payload: LLMTestConnectionRequest):
    """Gửi một prompt ngắn để kiểm tra độ trễ và tính khả dụng của API Key / Model."""
    url = payload.base_url.rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {payload.api_key}",
        "Content-Type": "application/json",
    }
    body = {
        "model": payload.model_name,
        "messages": [
            {"role": "user", "content": "Hi, respond with 'OK' and your model name in 10 words or less."}
        ],
        "max_tokens": 30,
        "temperature": 0.1,
        "stream": False,
    }

    start_time = time.time()
    try:
        async with httpx.AsyncClient(timeout=payload.timeout_seconds) as client:
            resp = await client.post(url, json=body, headers=headers)
            latency = int((time.time() - start_time) * 1000)

            if resp.status_code == 200:
                import json
                try:
                    data = resp.json()
                    content = data.get("choices", [{}])[0].get("message", {}).get("content", "").strip()
                except json.JSONDecodeError:
                    # Một số proxy (như 9router/GitHub Copilot) có thể trả về nhiều JSON object theo từng dòng (NDJSON)
                    content = ""
                    for line in resp.text.splitlines():
                        line = line.strip()
                        if not line:
                            continue
                        try:
                            chunk = json.loads(line)
                            msg = chunk.get("choices", [{}])[0].get("message", {}).get("content", "")
                            if msg:
                                content = msg.strip()
                                break
                        except json.JSONDecodeError:
                            continue
                return LLMTestConnectionResponse(
                    success=True,
                    latency_ms=latency,
                    message=f"Kết nối thành công! Phản hồi sau {latency}ms.",
                    response_sample=content,
                )
            else:
                err_text = resp.text[:300]
                return LLMTestConnectionResponse(
                    success=False,
                    latency_ms=latency,
                    message=f"Lỗi {resp.status_code}: {err_text}",
                )
    except Exception as e:
        latency = int((time.time() - start_time) * 1000)
        return LLMTestConnectionResponse(
            success=False,
            latency_ms=latency,
            message=f"Không thể kết nối tới endpoint: {str(e)}",
        )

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
    if payload.name == "llm-provider-config":
        reset_llm_cache()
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

# Keep private provider credentials on the SYSTEM_ADMIN routes only.
PUBLIC_SETTING_NAMES = frozenset({
    "adapt-practice-config",
    "theory-exam-config",
    "minicex-default-config",
    "cbd-default-config",
    "osce-exam-config",
})


@public_router.get("/settings/{name}")
async def get_public_setting(name: str):
    if name not in PUBLIC_SETTING_NAMES:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Setting not found")
    return await web_setting_service.get_setting(name)
