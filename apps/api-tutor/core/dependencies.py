from datetime import datetime, timezone
from typing import Union

from fastapi import Depends, HTTPException, Security, status
from fastapi.security import APIKeyCookie

from core.database import get_db
from models import RefreshToken, User, UserRole, ClassMember
from services.class_.class_member_service import check_membership

cookie_scheme = APIKeyCookie(name="session_id", auto_error=False)


async def get_current_user(
    session_id: str = Security(cookie_scheme),
    db=Depends(get_db),
) -> User:
    if not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    token_record = await RefreshToken.find_one(
        RefreshToken.token == session_id,
        RefreshToken.is_revoked == False,
        RefreshToken.expires_at > datetime.now(timezone.utc),
    )

    if not token_record:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")

    user = await User.find_one({"_id": token_record.user_id, "is_active": True})
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive")

    return user


def require_role(required_role: UserRole):
    async def role_checker(current_user: User = Depends(get_current_user)):
        if current_user.role != required_role and current_user.role != UserRole.SYSTEM_ADMIN:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return current_user
    return role_checker


async def require_class_access(
    class_id: str,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
) -> Union[User, ClassMember]:
    if current_user.role == UserRole.SYSTEM_ADMIN:
        return current_user

    member = await check_membership(db, class_id, str(current_user.id))
    if not member:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User is not a member of this class",
        )
    return member
