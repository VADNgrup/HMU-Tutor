from core.objectid import parse_object_id
from models.user import User
from models import LearningProfile
from schemas.tutor.learning_profile import LearningProfileResponse, UserInfo
from services.learning.profile_service import get_profiles_by_class_id

async def get_individual_path(profile_id: str, db):
    profile_oid = parse_object_id(profile_id)
    if profile_oid is None:
        return []

    profile = await LearningProfile.get(profile_oid)
    if not profile:
        return []

    return sorted(profile.path_steps, key=lambda step: step.step_order)


async def get_class_path_aggregate(class_id: str, db):
    profiles = await get_profiles_by_class_id(class_id, db)
    aggregate_data = []

    for profile in profiles:
        user = await User.get(profile.user_id)
        if user:
            user_info = UserInfo(id=user.id, full_name=user.full_name, role=user.role.value)
            profile_resp = LearningProfileResponse(
                id=profile.id,
                user_id=profile.user_id,
                specialty_code=profile.specialty_code,
                **profile.model_dump(include={"status", "topic_progress", "competency_progress",
                    "clinical_assessment_attempts", "theory_test_attempts", "active_path_id",
                    "graph_version", "progress_version"}),
                user_info=user_info,
                created_at=profile.created_at,
                updated_at=profile.updated_at,
            )
            aggregate_data.append({
                "profile": profile_resp,
                "current_path": sorted(profile.path_steps, key=lambda step: step.step_order),
            })

    return aggregate_data
