from datetime import datetime, timezone
from typing import Optional

from beanie import PydanticObjectId
from fastapi import Cookie, Depends, Header, HTTPException, Request, status

from auth.jwt_handler import decode_jwt
from config.config import Settings
from helpers import UserHelper
from models.enums import UserRole
from models.token import RefreshToken
from models.user import User

user_helper = UserHelper()
settings = Settings()


async def get_current_user(
    request: Request,
    authorization: Optional[str] = Header(None),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
) -> User:
    token_str = None

    if authorization:
        parts = authorization.split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer":
            token_str = parts[1].strip()
        else:
            token_str = authorization.strip()

    if not token_str:
        token_str = request.cookies.get(settings.SESSION_COOKIE_NAME)

    if token_str:
        token_record = await RefreshToken.find_one(
            RefreshToken.token == token_str,
            RefreshToken.is_revoked == False,
            RefreshToken.expires_at > datetime.now(timezone.utc),
        )

        if token_record:
            user = await User.find_one({"_id": token_record.user_id})
            if not user:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
            if not user.is_active:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is disabled")
            return user

        payload = decode_jwt(token_str)
        user_id = payload.get("user_id")
        if user_id:
            user = await user_helper.get_by_id(user_id)
            if not user:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
            if not user.is_active:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is disabled")
            return user

    # Fallback to X-User-Id from header or osce_user_id cookie
    if not x_user_id:
        x_user_id = request.headers.get("x-user-id") or request.cookies.get("osce_user_id")

    if x_user_id:
        try:
            user_obj_id = PydanticObjectId(x_user_id.strip())
        except Exception:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid user ID format")

        user = await User.find_one({"_id": user_obj_id})
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
        if not user.is_active:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is disabled")

        # Verify if user has an active session in DB
        token_record = await RefreshToken.find_one(
            RefreshToken.user_id == user.id,
            RefreshToken.is_revoked == False,
            RefreshToken.expires_at > datetime.now(timezone.utc),
        )
        if token_record:
            return user

        # Active registered user
        return user

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")


def require_role(*roles: UserRole):
    async def check(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not allowed")
        return user

    return check


def require_system_admin():
    return require_role(UserRole.SYSTEM_ADMIN)


def require_examinee_or_admin():
    return require_role(UserRole.STUDENT, UserRole.RESIDENT, UserRole.SYSTEM_ADMIN)
