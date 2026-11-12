import uuid
from typing import Optional
from fastapi import APIRouter, Body, Cookie, Depends, Header, HTTPException, Query, Request, Response, status
from fastapi.responses import RedirectResponse
from passlib.context import CryptContext

from auth.current_user import get_current_user
from auth.jwt_handler import sign_jwt
from config.config import Settings
from helpers import UserHelper
from models.enums import UserRole
from models.user import User
from schemas.user.user import UserCreate, UserData, UserSignIn
from service.auth.sso_service import SSOService

router = APIRouter()
hash_helper = CryptContext(schemes=["bcrypt"], deprecated="auto")
user_helper = UserHelper()
settings = Settings()


@router.post("/login")
async def user_login(response: Response, user_credentials: UserSignIn = Body(...)):
    user_exists = await user_helper.get_by_username(user_credentials.username)
    if not user_exists:
        user_exists = await user_helper.get_by_email(user_credentials.username)

    if user_exists:
        is_password_valid = hash_helper.verify(user_credentials.password, user_exists.password)
        if is_password_valid:
            session_token = await SSOService.create_session_for_user(user_exists)
            response.set_cookie(
                key=settings.SESSION_COOKIE_NAME,
                value=session_token,
                httponly=True,
                secure=False,
                samesite="lax",
                max_age=settings.SESSION_EXPIRE_HOURS * 3600,
            )
            jwt_data = sign_jwt(str(user_exists.id))
            jwt_data["session_id"] = session_token
            return jwt_data

    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Tài khoản hoặc mật khẩu không chính xác")


@router.get("/sso/url")
async def sso_url(redirect_to: Optional[str] = Query(None)):
    from urllib.parse import urlencode
    params = {
        "response_type": "code",
        "client_id": settings.GOOGLE_CLIENT_ID or "",
        "redirect_uri": settings.GOOGLE_REDIRECT_URI or "",
        "scope": "openid email profile",
        "access_type": "offline",
        "prompt": "consent",
    }
    if redirect_to:
        params["state"] = redirect_to
    return {"url": f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}"}


@router.get("/sso/login")
async def sso_login(redirect_to: Optional[str] = Query(None)):
    from urllib.parse import urlencode
    params = {
        "response_type": "code",
        "client_id": settings.GOOGLE_CLIENT_ID or "",
        "redirect_uri": settings.GOOGLE_REDIRECT_URI or "",
        "scope": "openid email profile",
        "access_type": "offline",
        "prompt": "consent",
    }
    if redirect_to:
        params["state"] = redirect_to
    auth_url = f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(params)}"
    return RedirectResponse(url=auth_url, status_code=status.HTTP_307_TEMPORARY_REDIRECT)


@router.get("/sso/callback")
@router.head("/sso/callback")
async def sso_callback(
    response: Response,
    code: Optional[str] = Query(None),
    redirect_to: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
):
    if not code:
        return Response(status_code=200)

    try:
        user, session_token = await SSOService.process_sso_callback(code)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"SSO failed: {str(e)}")

    target_url = redirect_to or state or (settings.ALLOWED_ORIGINS.split(",")[0] + "/trang-chu")
    separator = "&" if "?" in target_url else "?"
    redirect_with_token = f"{target_url}{separator}session_id={session_token}"
    redirect_resp = RedirectResponse(url=redirect_with_token, status_code=status.HTTP_302_FOUND)
    redirect_resp.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session_token,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=settings.SESSION_EXPIRE_HOURS * 3600,
    )
    return redirect_resp


@router.get("/ws-token")
async def get_ws_token(current_user: User = Depends(get_current_user)):
    return sign_jwt(str(current_user.id))


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    authorization: Optional[str] = Header(None),
    current_user: User = Depends(get_current_user),
):
    token_str = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if not token_str and authorization:
        parts = authorization.split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer":
            token_str = parts[1].strip()

    if token_str:
        await SSOService.revoke_session(token_str)

    response.delete_cookie(settings.SESSION_COOKIE_NAME)
    return {"message": "Logged out"}


@router.post("/refresh")
async def refresh(
    request: Request,
    response: Response,
    authorization: Optional[str] = Header(None),
):
    token_str = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if not token_str and authorization:
        parts = authorization.split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer":
            token_str = parts[1].strip()

    if not token_str:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    try:
        new_token_str, expiry = await SSOService.refresh_session(token_str)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=new_token_str,
        httponly=True,
        secure=False,
        samesite="lax",
        max_age=settings.SESSION_EXPIRE_HOURS * 3600,
    )
    return {"session_id": new_token_str, "expires_at": expiry.isoformat()}


@router.get("/me")
async def get_me(current_user: User = Depends(get_current_user)):
    return {
        "id": str(current_user.id),
        "_id": str(current_user.id),
        "code": current_user.code,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "role": current_user.role,
        "avatar_url": current_user.avatar_url,
        "specialty_code": current_user.specialty_code,
        "is_active": current_user.is_active,
        "created_at": current_user.created_at.isoformat() if current_user.created_at else None,
    }


@router.post("/signup", response_model=UserData)
async def user_signup(user_data: UserCreate = Body(...)):
    username_exists = await user_helper.get_by_username(user_data.username)
    if username_exists:
        raise HTTPException(status_code=409, detail="Username này đã được sử dụng")

    email_exists = await user_helper.get_by_email(user_data.email)
    if email_exists:
        raise HTTPException(status_code=409, detail="Email này đã được đăng ký")

    hashed_password = hash_helper.hash(user_data.password)

    new_user = User(
        full_name=user_data.name,
        username=user_data.username,
        password=hashed_password,
        email=user_data.email,
        role=UserRole.STUDENT,
        google_sub=f"local_{uuid.uuid4().hex}",
    )

    created_user = await user_helper.create(new_user)
    return created_user.model_dump()


@router.get("/search")
async def search_users(
    q: str = Query(""),
    role: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    result = await user_helper.search_users(
        search_text=q,
        role=role,
        page=page,
        page_size=page_size,
        sort=[("created_at", -1)],
    )
    result["data"] = [u.model_dump() for u in result["data"]]
    return result
