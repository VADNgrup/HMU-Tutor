from fastapi import APIRouter, Depends, HTTPException, Query, Response, Cookie
from sqlalchemy.ext.asyncio import AsyncSession
from core.database import get_db
from core.config import settings
from services.auth.auth_service import process_sso_callback, revoke_session
from models.auth.user import User
from core.dependencies import get_current_user


router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])

@router.get("/sso/callback")
async def sso_callback(
    response: Response,
    code: str = Query(..., description="Google OAuth2 code"),
    db: AsyncSession = Depends(get_db)
):
    try:
        user, session_token = await process_sso_callback(db, code)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"SSO failed: {str(e)}")

    # Set HttpOnly Cookie
    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session_token,
        httponly=True,
        secure=False,  
        samesite="lax",
        max_age=settings.SESSION_EXPIRE_HOURS * 24 * 60 * 60
    )
    return {"message": "Login successful", "user_id": user.id}

@router.post("/logout")
async def logout(
    response: Response,
    session_id: str = Cookie(None, alias=settings.SESSION_COOKIE_NAME),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user), 
):
    if session_id:
        await revoke_session(db, session_id)
    
    response.delete_cookie(settings.SESSION_COOKIE_NAME)
    return {"message": "Logged out"}