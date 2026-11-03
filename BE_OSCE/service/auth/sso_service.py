import uuid
from datetime import datetime, timedelta, timezone
from typing import Tuple

import httpx

from config.config import Settings
from models.enums import UserRole
from models.token import RefreshToken
from models.user import User

settings = Settings()


class SSOService:
    @staticmethod
    async def process_sso_callback(code: str) -> Tuple[User, str]:
        if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
            raise ValueError("Google OAuth credentials are not configured")

        async with httpx.AsyncClient(timeout=30.0) as client:
            token_resp = await client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET,
                    "redirect_uri": settings.GOOGLE_REDIRECT_URI,
                    "grant_type": "authorization_code",
                },
            )
            token_data = token_resp.json()
            if "access_token" not in token_data:
                err_msg = token_data.get("error_description") or token_data.get("error") or str(token_data)
                raise ValueError(f"Failed to exchange code: {err_msg}")

            user_resp = await client.get(
                "https://www.googleapis.com/oauth2/v2/userinfo",
                headers={"Authorization": f"Bearer {token_data['access_token']}"},
            )
            google_info = user_resp.json()

        google_sub = google_info.get("id")
        email = google_info.get("email")
        name = google_info.get("name") or email
        picture = google_info.get("picture")

        user = None
        if google_sub:
            user = await User.find_one(User.google_sub == google_sub)
        if not user and email:
            user = await User.find_one(User.email == email)

        if not user:
            user = User(
                email=email,
                full_name=name,
                google_sub=google_sub,
                avatar_url=picture,
                role=UserRole.STUDENT,
            )
            await user.insert()
        else:
            changed = False
            if google_sub and not user.google_sub:
                user.google_sub = google_sub
                changed = True
            if picture and not user.avatar_url:
                user.avatar_url = picture
                changed = True
            if changed:
                await user.save()

        session_token = str(uuid.uuid4())
        expiry = datetime.now(timezone.utc) + timedelta(hours=settings.SESSION_EXPIRE_HOURS)
        new_token = RefreshToken(
            token=session_token,
            user_id=user.id,
            expires_at=expiry,
        )
        await new_token.insert()

        return user, session_token

    @staticmethod
    async def create_session_for_user(user: User) -> str:
        session_token = str(uuid.uuid4())
        expiry = datetime.now(timezone.utc) + timedelta(hours=settings.SESSION_EXPIRE_HOURS)
        new_token = RefreshToken(
            token=session_token,
            user_id=user.id,
            expires_at=expiry,
        )
        await new_token.insert()
        return session_token

    @staticmethod
    async def revoke_session(token_str: str) -> None:
        token_record = await RefreshToken.find_one(RefreshToken.token == token_str)
        if token_record:
            token_record.is_revoked = True
            await token_record.save()

    @staticmethod
    async def refresh_session(token_str: str) -> Tuple[str, datetime]:
        token_record = await RefreshToken.find_one(
            RefreshToken.token == token_str,
            RefreshToken.is_revoked == False,
            RefreshToken.expires_at > datetime.now(timezone.utc),
        )
        if not token_record:
            raise ValueError("Invalid or expired session")

        token_record.is_revoked = True
        await token_record.save()

        new_token_str = str(uuid.uuid4())
        expiry = datetime.now(timezone.utc) + timedelta(hours=settings.SESSION_EXPIRE_HOURS)
        new_record = RefreshToken(
            token=new_token_str,
            user_id=token_record.user_id,
            expires_at=expiry,
        )
        await new_record.insert()
        return new_token_str, expiry
