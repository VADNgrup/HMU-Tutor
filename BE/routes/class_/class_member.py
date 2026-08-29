from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from uuid import UUID

from core.database import get_db
from core.dependencies import get_current_user, require_role
from models.auth.user import User, UserRole
from models.class_.class_member import ClassMember
from schemas.class_.class_member import (
    ClassMemberCreate, ClassMemberBulkCreate, 
    ClassMemberAssign, ClassMemberResponse, ClassMemberListResponse, ClassRole
)
from services.class_ import class_member_service

router = APIRouter(prefix="/api/v1/classes/{class_id}/members", tags=["Member Management"])

@router.post("", response_model=ClassMemberResponse, status_code=status.HTTP_201_CREATED)
async def add_member(
    class_id: UUID,
    member_in: ClassMemberCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN)) 
):
    new_member = await class_member_service.add_member(db, class_id, member_in.user_id, member_in.class_role)
    if not new_member:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="User is already a member of this class")
    return new_member

@router.post("/bulk", response_model=List[ClassMemberResponse], status_code=status.HTTP_201_CREATED)
async def bulk_add_members(
    class_id: UUID,
    members_in: ClassMemberBulkCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    return await class_member_service.bulk_add_members(db, class_id, members_in.user_ids, members_in.class_role)

@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    class_id: UUID,
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    is_removed = await class_member_service.remove_member(db, class_id, user_id)
    if not is_removed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in this class")

@router.patch("/{user_id}/role", response_model=ClassMemberResponse)
async def assign_class_role(
    class_id: UUID,
    user_id: UUID,
    role_in: ClassMemberAssign,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN)) 
):
    updated_member = await class_member_service.assign_class_role(db, class_id, user_id, role_in.class_role)
    if not updated_member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in this class")
    return updated_member