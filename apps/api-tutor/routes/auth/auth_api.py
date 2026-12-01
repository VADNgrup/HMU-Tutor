from fastapi import APIRouter, Depends, HTTPException, Query, Response, Cookie
from core.database import get_db
from core.config import settings
from services.auth.auth_service import process_sso_callback, revoke_session
from models import User
from core.dependencies import get_current_user


router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])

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
<<<<<<< HEAD
        secure=False,
=======
        secure=settings.GOOGLE_REDIRECT_URI.startswith("https://"),
>>>>>>> origin/dev-backend-3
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
