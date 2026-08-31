from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from models.learning.path_step import LearningPathStep, StepStatus
from services.learning.profile_service import get_profiles_by_class_id
from schemas.learning.profile import UserInfo

async def get_individual_path(profile_id: str, db: AsyncSession):
    result = await db.execute(
        select(LearningPathStep)
        .where(LearningPathStep.profile_id == profile_id)
        .order_by(LearningPathStep.step_order)
    )
    steps = result.scalars().all()

    return steps if steps else []

async def get_class_path_aggregate(class_id: str, db: AsyncSession):
    from models.auth.user import User
    
    profiles = await get_profiles_by_class_id(class_id, db)
    aggregate_data = []
    
    for profile in profiles:
        # Lấy path
        path_result = await db.execute(
            select(LearningPathStep)
            .where(LearningPathStep.profile_id == profile.id)
            .order_by(LearningPathStep.step_order)
        )
        steps = path_result.scalars().all()
        
        user_result = await db.execute(select(User).where(User.id == profile.user_id))
        user = user_result.scalar_one_or_none()
        
        if user:
            user_info = UserInfo(id=user.id, full_name=user.full_name, role=user.role.value)
            from schemas.learning.profile import LearningProfileResponse
            profile_resp = LearningProfileResponse(
                id=profile.id, user_id=profile.user_id, user_info=user_info,
                created_at=profile.created_at, updated_at=profile.updated_at
            )
            aggregate_data.append({
                "profile": profile_resp,
                "current_path": steps
            })
            
    return aggregate_data