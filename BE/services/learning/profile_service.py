import uuid
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from models.learning.profile import LearningProfile
from models.class_.class_member import ClassMember

async def auto_create_profile(user_id: str, db: AsyncSession):
    profile = LearningProfile(id=str(uuid.uuid4()), user_id=user_id)
    db.add(profile)
    await db.commit()
    await db.refresh(profile)
    return profile

async def get_profile_by_user_id(user_id: str, db: AsyncSession):
    result = await db.execute(
        select(LearningProfile).where(LearningProfile.user_id == user_id)
    )
    return result.scalar_one_or_none()

async def get_profiles_by_class_id(class_id: str, db: AsyncSession):
    member_result = await db.execute(
        select(ClassMember.user_id).where(ClassMember.class_id == class_id)
    )
    user_ids = [row[0] for row in member_result.fetchall()]
    
    if not user_ids:
        return []
        
    result = await db.execute(
        select(LearningProfile).where(LearningProfile.user_id.in_(user_ids))
    )
    return result.scalars().all()