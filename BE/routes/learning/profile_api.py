from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from core.database import get_db
from core.dependencies import get_current_user, require_class_access
from models.auth.user import User, UserRole
from models.class_.class_member import ClassMember
from services.learning.profile_service import get_profile_by_user_id, get_profiles_by_class_id
from schemas.learning.profile import LearningProfileResponse, UserInfo

router = APIRouter(prefix="/api/v1/learning-profiles", tags=["Learning Profile"])

@router.get("/me", response_model=LearningProfileResponse)
async def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    profile = await get_profile_by_user_id(current_user.id, db)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    
    user_info = UserInfo(id=current_user.id, full_name=current_user.full_name, role=current_user.role.value)
    return LearningProfileResponse(
        id=profile.id, user_id=profile.user_id, user_info=user_info,
        created_at=profile.created_at, updated_at=profile.updated_at
    )

@router.get("/{user_id}", response_model=LearningProfileResponse)
async def get_user_profile(
    user_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if current_user.id == user_id:
        pass
    elif current_user.role == UserRole.SYSTEM_ADMIN:
        pass
    elif current_user.role == UserRole.SYSTEM_ADMIN:
        teacher_classes_result = await db.execute(
            select(ClassMember.class_id).where(ClassMember.user_id == current_user.id)
        )
        teacher_class_ids = [row[0] for row in teacher_classes_result]
        if not teacher_class_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Teacher is not assigned to any class"
            )

        target_in_class_result = await db.execute(
            select(ClassMember.id).where(
                ClassMember.class_id.in_(teacher_class_ids),
                ClassMember.user_id == user_id
            )
        )
        
        if not target_in_class_result.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to view this user's profile"
            )
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions"
        )
    
    profile = await get_profile_by_user_id(user_id, db)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
        
    user_result = await db.execute(select(User).where(User.id == user_id))
    user = user_result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
        
    user_info = UserInfo(id=user.id, full_name=user.full_name, role=user.role.value)
    return LearningProfileResponse(
        id=profile.id, user_id=profile.user_id, user_info=user_info,
        created_at=profile.created_at, updated_at=profile.updated_at
    )

@router.get("/class/{class_id}", response_model=list[LearningProfileResponse])
async def get_class_profiles(
    class_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    member_access: ClassMember = Depends(require_class_access)
):
    profiles = await get_profiles_by_class_id(class_id, db)
    responses = []
    for profile in profiles:
        user_result = await db.execute(select(User).where(User.id == profile.user_id))
        user = user_result.scalar_one_or_none()
        if user:
            user_info = UserInfo(id=user.id, full_name=user.full_name, role=user.role.value)
            responses.append(LearningProfileResponse(
                id=profile.id, 
                user_id=profile.user_id, 
                user_info=user_info,
                created_at=profile.created_at, 
                updated_at=profile.updated_at
            ))
    return responses