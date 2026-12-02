from fastapi import APIRouter, Depends, HTTPException, Query, Response, Cookie
from pydantic import BaseModel
from core.database import get_db
from core.config import settings
from services.auth.auth_service import process_sso_callback, authenticate_with_password, revoke_session, hash_password, verify_password
from models import User
from core.dependencies import get_current_user


router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


class PasswordLoginRequest(BaseModel):
    username: str
    password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


@router.post("/change-password")
async def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
):
    if not current_user.password_hash:
        raise HTTPException(status_code=400, detail="Tài khoản đăng nhập bằng Google không hỗ trợ đổi mật khẩu tại đây")
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Mật khẩu hiện tại không chính xác")
    if len(payload.new_password.strip()) < 3:
        raise HTTPException(status_code=400, detail="Mật khẩu mới phải có ít nhất 3 ký tự")

    current_user.password_hash = hash_password(payload.new_password)
    await current_user.save()
    return {"message": "Đổi mật khẩu thành công"}


@router.post("/login")
async def password_login(
    payload: PasswordLoginRequest,
    response: Response,
    db=Depends(get_db),
):
    try:
        user, session_token = await authenticate_with_password(db, payload.username, payload.password)
    except ValueError as e:
        raise HTTPException(status_code=401, detail=str(e))

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session_token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=settings.SESSION_EXPIRE_HOURS * 60 * 60,
    )
    return {
        "message": "Đăng nhập thành công",
        "user": {
            "id": str(user.id),
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
            "specialty_code": user.specialty_code,
        },
    }

@router.get("/sso/callback")
@router.head("/sso/callback")
async def sso_callback(
    response: Response,
    code: str = Query(None, description="Google OAuth2 code"),
    redirect_to: str | None = Query(None, description="Frontend redirect URL"),
    db=Depends(get_db)
):
    if not code:
        return Response(status_code=200)
    try:
        user, session_token = await process_sso_callback(db, code)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"SSO failed: {str(e)}")

    # Set HttpOnly Cookie
    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session_token,
        httponly=True,
        secure=settings.GOOGLE_REDIRECT_URI.startswith("https://"),
        samesite="lax",
        max_age=settings.SESSION_EXPIRE_HOURS * 60 * 60
    )
    if redirect_to:
        from fastapi.responses import RedirectResponse
        res = RedirectResponse(url=redirect_to)
        res.set_cookie(
            key=settings.SESSION_COOKIE_NAME,
            value=session_token,
            httponly=True,
            secure=settings.GOOGLE_REDIRECT_URI.startswith("https://"),
            samesite="lax",
            max_age=settings.SESSION_EXPIRE_HOURS * 60 * 60
        )
        return res

    from fastapi.responses import RedirectResponse
    default_redirect_url = settings.ALLOWED_ORIGINS.split(",")[0] + "/trang-chu"
    res = RedirectResponse(url=default_redirect_url)
    res.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session_token,
        httponly=True,
        secure=settings.GOOGLE_REDIRECT_URI.startswith("https://"),
        samesite="lax",
        max_age=settings.SESSION_EXPIRE_HOURS * 60 * 60
    )
    return res

@router.post("/logout")
async def logout(
    response: Response,
    session_id: str = Cookie(None, alias=settings.SESSION_COOKIE_NAME),
    db=Depends(get_db),
    current_user: User = Depends(get_current_user), 
):
    if session_id:
        await revoke_session(db, session_id)
    
    response.delete_cookie(settings.SESSION_COOKIE_NAME)
    return {"message": "Logged out"}
