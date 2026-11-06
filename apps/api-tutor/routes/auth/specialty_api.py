from fastapi import APIRouter, Depends, HTTPException, status

from core.database import get_db
from core.dependencies import get_current_user, require_role
from models import User, UserRole, Specialty
from schemas.auth.specialty import SpecialtyResponse, UserSpecialtyAssign
from services.auth import specialty_service

router = APIRouter(prefix="/api/v1/specialties", tags=["Specialties"])

@router.get("", response_model=list[SpecialtyResponse])
async def get_all_specialties(
    db=Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await specialty_service.get_all_specialties(db)

@router.post("/assign", response_model=SpecialtyResponse)
async def assign_specialty(
    assignment: UserSpecialtyAssign,
    db=Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    specialty = await specialty_service.assign_specialty_to_user(
        db, 
        assignment.user_id,
        assignment.specialty_id,
    )
    
    if not specialty:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="User or Specialty not found"
        )
    
    return specialty
