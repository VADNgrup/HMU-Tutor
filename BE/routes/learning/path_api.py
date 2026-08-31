from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from core.database import get_db
from core.dependencies import get_current_user, require_class_access
from models.auth.user import User, UserRole
from models.class_.class_member import ClassMember
from services.learning.profile_service import get_profile_by_user_id
from services.learning.path_service import get_individual_path, get_class_path_aggregate
from schemas.learning.path_step import LearningPathStepResponse, ClassLearningPathAggregateResponse, ProfileWithPathResponse

router = APIRouter(prefix="/api/v1/learning-paths", tags=["Learning Path"])

@router.get("/me", response_model=list[LearningPathStepResponse])
async def get_my_path(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    profile = await get_profile_by_user_id(current_user.id, db)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return await get_individual_path(profile.id, db)

@router.get("/{user_id}", response_model=list[LearningPathStepResponse])
async def get_user_path(
    user_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    profile = await get_profile_by_user_id(user_id, db)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return await get_individual_path(profile.id, db)

@router.get("/class/{class_id}", response_model=ClassLearningPathAggregateResponse)
async def get_class_path_aggregate_api(
    class_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    member_access: ClassMember = Depends(require_class_access)
):
    # Chỉ Admin hoặc Teacher của lớp mới xem được
    if current_user.role not in [UserRole.SYSTEM_ADMIN, UserRole.TEACHER]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
        
    aggregate_data = await get_class_path_aggregate(class_id, db)
    
    profiles_with_paths = []
    for item in aggregate_data:
        profiles_with_paths.append(ProfileWithPathResponse(
            profile=item["profile"],
            current_path=item["current_path"]
        ))
        
    return ClassLearningPathAggregateResponse(
        class_id=class_id,
        total_residents=len(profiles_with_paths),
        profiles_with_paths=profiles_with_paths
    )