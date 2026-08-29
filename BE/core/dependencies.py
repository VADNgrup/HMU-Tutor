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

async def get_current_user_in_class(
    class_id: UUID, 
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> ClassMember:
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

def require_class_role(required_role: ClassRole):
    async def role_checker(current_user: User = Depends(get_current_user), member: ClassMember = Depends(get_current_user_in_class)):
        if current_user.role == UserRole.SYSTEM_ADMIN:
            return member
        if member.class_role != required_role:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, 
                detail=f"Requires class role: {required_role}"
            )
        return member
    return role_checker