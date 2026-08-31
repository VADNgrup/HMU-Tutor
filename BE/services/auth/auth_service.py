import httpx
import uuid
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from models.auth.user import User, UserRole
from models.auth.token import RefreshToken
from core.config import settings
from core.security import generate_session_token, get_session_expiry
from services.learning.profile_service import auto_create_profile

async def process_sso_callback(db: AsyncSession, code: str) -> tuple[User, str]:
    async with httpx.AsyncClient() as client:
        token_resp = await client.post("https://oauth2.googleapis.com/token", data={
            "code": code,
            "client_id": settings.GOOGLE_CLIENT_ID,
            "client_secret": settings.GOOGLE_CLIENT_SECRET,
            "redirect_uri": settings.GOOGLE_REDIRECT_URI,
            "grant_type": "authorization_code"
        })
        token_data = token_resp.json()
        if "access_token" not in token_data:
            raise ValueError("Failed to exchange code")
            
        user_resp = await client.get("https://www.googleapis.com/oauth2/v2/userinfo", headers={
            "Authorization": f"Bearer {token_data['access_token']}"
        })
        google_info = user_resp.json()

    result = await db.execute(select(User).where(User.google_sub == google_info["id"]))
    user = result.scalar_one_or_none()

    if not user:
        user = User(
            id=str(uuid.uuid4()),
            email=google_info["email"],
            full_name=google_info["name"],
            google_sub=google_info["id"],
            role=UserRole.RESIDENT
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)

        await auto_create_profile(user.id, db)

    session_token = generate_session_token()
    new_token = RefreshToken(
        id=str(uuid.uuid4()),
        token=session_token,
        user_id=user.id,
        expires_at=get_session_expiry()
    )
    db.add(new_token)
    await db.commit()

    return user, session_token

async def revoke_session(db: AsyncSession, token_str: str):
    result = await db.execute(select(RefreshToken).where(RefreshToken.token == token_str))
    token_record = result.scalar_one_or_none()
    if token_record:
        token_record.is_revoked = True
        await db.commit()