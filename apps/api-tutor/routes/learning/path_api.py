from fastapi import APIRouter, Depends, HTTPException
from core.database import get_db
from core.dependencies import get_current_user, require_class_access
from models import User, UserRole, ClassMember
from services.learning import profile_service
from services.learning import path_service
from services.class_.teacher_access import class_members
from schemas.tutor.learning_profile import (
    LearningPathStepResponse,
    ClassLearningPathAggregateResponse,
    ProfileWithPathResponse,
    LongTermCurriculumPathResponse,
)

router = APIRouter(prefix="/api/v1/learning-paths", tags=["Learning Path"])

@router.get("/curriculum/me", response_model=LongTermCurriculumPathResponse | None)
async def get_my_long_term_curriculum_path(
    specialty_code: str | None = None,
    with_ai: bool = False,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db)
):
    """Lộ trình dài hạn theo khung chương trình đào tạo BSNT (dạng list các học phần & chuyên đề, hỗ trợ phân tích AI)."""
    return await path_service.get_long_term_curriculum_path(str(current_user.id), specialty_code, with_ai=with_ai)

@router.get("/curriculum/user/{user_id}", response_model=LongTermCurriculumPathResponse | None)
async def get_user_long_term_curriculum_path(
    user_id: str,
    specialty_code: str | None = None,
    with_ai: bool = False,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db)
):
    """Lộ trình dài hạn của một học viên cụ thể (dành cho Giảng viên / Quản trị viên)."""
    return await path_service.get_long_term_curriculum_path(user_id, specialty_code, with_ai=with_ai)

@router.get("/me", response_model=list[LearningPathStepResponse])
async def get_my_path(
    current_user: User = Depends(get_current_user),
    db=Depends(get_db)
):
    profile = await profile_service.get_profile_by_user_id(current_user.id, db)
    if not profile:
        profile = await profile_service.auto_create_profile(str(current_user.id), db)
    if not profile:
        return []
    return await path_service.get_individual_path(profile.id, db)

@router.get("/{user_id}", response_model=list[LearningPathStepResponse])
async def get_user_path(
    user_id: str,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db)
):
    profile = await profile_service.get_profile_by_user_id(user_id, db)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return await path_service.get_individual_path(profile.id, db)

@router.get("/class/{class_id}", response_model=ClassLearningPathAggregateResponse)
async def get_class_path_aggregate_api(
    class_id: str,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
    member_access: ClassMember = Depends(require_class_access)
):
    if current_user.role not in [UserRole.SYSTEM_ADMIN, UserRole.TEACHER]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    await class_members(current_user, class_id)
        
    aggregate_data = await path_service.get_class_path_aggregate(class_id, db)
    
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
