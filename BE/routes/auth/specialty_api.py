from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from core.database import get_db
from core.dependencies import get_current_user, require_role
from models.auth.user import User, UserRole
from models.auth.specialty import Specialty
from schemas.auth.specialty import SpecialtyResponse, UserSpecialtyAssign
from services.auth import specialty_service

router = APIRouter(prefix="/api/v1/specialties", tags=["Specialties"])

@router.get("", response_model=list[SpecialtyResponse])
async def get_all_specialties(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Lấy danh sách tất cả chuyên ngành (đã login)"""
    return await specialty_service.get_all_specialties(db)

@router.post("/assign", response_model=SpecialtyResponse)
async def assign_specialty(
    assignment: UserSpecialtyAssign,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    """Gán chuyên ngành cho user (chỉ SYSTEM_ADMIN)"""
    user = await specialty_service.assign_specialty_to_user(
        db, 
        UUID(assignment.user_id), 
        UUID(assignment.specialty_id)
    )
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="User or Specialty not found"
        )
    
    return user.specialty