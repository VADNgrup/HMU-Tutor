from fastapi import Depends, HTTPException, status, Cookie, Security
from fastapi.security import APIKeyCookie
from sqlalchemy.ext.asyncio import AsyncSession
from core.database import get_db
from models.auth.user import User, UserRole
from models.auth.token import RefreshToken
from models.class_.class_member import ClassMember, ClassRole
from sqlalchemy import select
from datetime import datetime, timezone
from uuid import UUID
from typing import Union

cookie_scheme = APIKeyCookie(name="session_id", auto_error=False)

async def get_current_user(
    session_id: str = Security(cookie_scheme),
    db: AsyncSession = Depends(get_db)
) -> User:
    if not session_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    # Query token trong DB
    result = await db.execute(
        select(RefreshToken).where(
            RefreshToken.token == session_id,
            RefreshToken.is_revoked == False,
            RefreshToken.expires_at > datetime.now(timezone.utc)
        )
    )
    token_record = result.scalar_one_or_none()

    if not token_record:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session")

    user_result = await db.execute(select(User).where(User.id == token_record.user_id, User.is_active == True))
    user = user_result.scalar_one_or_none()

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
    class_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> Union[User, ClassMember]:
    if current_user.role == UserRole.SYSTEM_ADMIN:
        return current_user
    
    result = await db.execute(
        select(ClassMember).where(
            ClassMember.class_id == class_id,
            ClassMember.user_id == current_user.id
        )
    )
    member = result.scalar_one_or_none()

    if not member:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail="User is not a member of this class"
        )
    return member
