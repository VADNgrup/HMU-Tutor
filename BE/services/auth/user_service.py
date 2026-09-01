from models.auth.user import User, UserRole
from schemas.auth.user import UserUpdate
from services.learning.profile_service import auto_create_profile
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Dict, Any
import uuid


async def get_users(db: AsyncSession, skip: int = 0, limit: int = 50) -> list[User]:
    result = await db.execute(select(User).offset(skip).limit(limit))
    return result.scalars().all()

async def get_user(db: AsyncSession, user_id: str) -> User | None:
    result = await db.execute(select(User).where(User.id == user_id))
    return result.scalar_one_or_none()

async def update_user(db: AsyncSession, user_id: str, update_data: UserUpdate) -> User | None:
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        return None
    
    update_dict = update_data.model_dump(exclude_unset=True)
    for key, value in update_dict.items():
        setattr(user, key, value)

    await db.commit()
    await db.refresh(user)
    return user

async def bulk_create_users(db: AsyncSession, users_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    results = {"success": 0, "failed": 0, "errors": [], "created_user_ids": []}
    
    for idx, data in enumerate(users_data, start=1):
        try:
            existing = await db.execute(
                select(User).where(User.email == data["email"])
            )
            if existing.scalar_one_or_none():
                results["errors"].append(f"Dòng {idx}: Email {data['email']} đã tồn tại")
                results["failed"] += 1
                continue
            
            new_user = User(
                id=str(uuid.uuid4()),
                email=data["email"],
                full_name=data["full_name"],
                role=UserRole(data.get("role", "RESIDENT")),
                google_sub=data["email"], 
                is_active=True
            )
            db.add(new_user)
            await db.flush() 

            await auto_create_profile(new_user.id, db)
            
            results["success"] += 1
            results["created_user_ids"].append(new_user.id)
            
        except Exception as e:
            results["failed"] += 1
            results["errors"].append(f"Row {idx}: {str(e)}")
    
    await db.commit()
    return results