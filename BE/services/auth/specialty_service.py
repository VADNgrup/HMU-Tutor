from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from uuid import UUID
from typing import Optional, List

from models.auth.user import User
from models.auth.specialty import Specialty

async def get_specialty(db: AsyncSession, specialty_id: UUID) -> Optional[Specialty]:
    result = await db.execute(select(Specialty).where(Specialty.id == specialty_id))
    return result.scalar_one_or_none()

async def get_all_specialties(db: AsyncSession) -> List[Specialty]:
    result = await db.execute(
        select(Specialty).order_by(Specialty.major_specialty, Specialty.name)
    )
    return result.scalars().all()


async def assign_specialty_to_user(
    db: AsyncSession, 
    user_id: UUID, 
    specialty_id: UUID
) -> Optional[User]:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    
    if not user:
        return None
    
    specialty = await get_specialty(db, specialty_id)
    if not specialty:
        return None
    
    user.specialty_id = specialty_id
    await db.commit()
    await db.refresh(user)
    
    return user