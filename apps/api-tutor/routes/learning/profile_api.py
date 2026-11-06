from fastapi import APIRouter, Depends, HTTPException, status

from core.database import get_db
from core.dependencies import get_current_user, require_class_access
from models import User, UserRole, Class, ClassMember
from services.learning import profile_service
from services.class_.teacher_access import class_members
from schemas.tutor.learning_profile import LearningProfileResponse, UserInfo

router = APIRouter(prefix="/api/v1/learning-profiles", tags=["Learning Profile"])


@router.get("/me", response_model=LearningProfileResponse)
async def get_my_profile(
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    profile = await profile_service.get_profile_by_user_id(current_user.id, db)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    user_info = UserInfo(id=current_user.id, full_name=current_user.full_name, role=current_user.role.value)
    return LearningProfileResponse(
        id=profile.id,
        user_id=profile.user_id,
        specialty_code=profile.specialty_code,
        **profile.model_dump(include={"status", "competency_progress",
            "clinical_assessment_attempts", "theory_test_attempts", "active_path_id",
            "graph_version", "progress_version"}),
        user_info=user_info,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


@router.get("/{user_id}", response_model=LearningProfileResponse)
async def get_user_profile(
    user_id: str,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    if str(current_user.id) == user_id:
        pass
    elif current_user.role == UserRole.SYSTEM_ADMIN:
        pass
    elif current_user.role == UserRole.TEACHER:
        teacher_classes = await Class.find({
            "members": {"$elemMatch": {"user_id": current_user.id, "class_role": "TEACHER"}},
        }).to_list()
        teacher_class_ids = [class_obj.id for class_obj in teacher_classes]
        if not teacher_class_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Teacher is not assigned to any class",
            )

        has_access = any(
            any(str(member.user_id) == user_id for member in class_obj.members)
            for class_obj in teacher_classes
        )
        if not has_access:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to view this user's profile",
            )
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions",
        )

    profile = await profile_service.get_profile_by_user_id(user_id, db)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    user = await User.get(profile.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user_info = UserInfo(id=user.id, full_name=user.full_name, role=user.role.value)
    return LearningProfileResponse(
        id=profile.id,
        user_id=profile.user_id,
        specialty_code=profile.specialty_code,
        **profile.model_dump(include={"status", "competency_progress",
            "clinical_assessment_attempts", "theory_test_attempts", "active_path_id",
            "graph_version", "progress_version"}),
        user_info=user_info,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


@router.get("/class/{class_id}", response_model=list[LearningProfileResponse])
async def get_class_profiles(
    class_id: str,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
    member_access: ClassMember = Depends(require_class_access),
):
    if current_user.role == UserRole.TEACHER:
        await class_members(current_user, class_id)
    profiles = await profile_service.get_profiles_by_class_id(class_id, db)
    responses = []
    for profile in profiles:
        user = await User.get(profile.user_id)
        if user:
            user_info = UserInfo(id=user.id, full_name=user.full_name, role=user.role.value)
            responses.append(LearningProfileResponse(
                id=profile.id,
                user_id=profile.user_id,
                specialty_code=profile.specialty_code,
                **profile.model_dump(include={"status", "competency_progress",
                    "clinical_assessment_attempts", "theory_test_attempts", "active_path_id",
                    "graph_version", "progress_version"}),
                user_info=user_info,
                created_at=profile.created_at,
                updated_at=profile.updated_at,
            ))
    return responses
