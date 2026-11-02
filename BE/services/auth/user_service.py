from datetime import datetime, timezone
from typing import Any, Dict, List

from core.objectid import parse_object_id
from models import User, UserRole
from schemas.auth.user import UserUpdate
from services.learning.profile_service import auto_create_profile, sync_profile_specialty


async def get_users(db, skip: int = 0, limit: int = 50) -> list[User]:
    return await User.find_all(skip=skip, limit=limit).to_list()


async def get_user(db, user_id: str) -> User | None:
    oid = parse_object_id(user_id)
    if oid is None:
        return None
    return await User.get(oid)


async def update_user(db, user_id: str, update_data: UserUpdate) -> User | None:
    user = await get_user(db, user_id)
    if not user:
        return None

    update_dict = update_data.model_dump(exclude_unset=True)
    for key, value in update_dict.items():
        setattr(user, key, value)
    user.updated_at = datetime.now(timezone.utc)

    await user.save()
    if "specialty_code" in update_dict:
        await sync_profile_specialty(user.id, user.specialty_code)
    return user


async def bulk_create_users(db, users_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    results = {"success": 0, "failed": 0, "errors": [], "created_user_ids": []}

    for idx, data in enumerate(users_data, start=1):
        try:
            existing = await User.find_one(User.email == data["email"])
            if existing:
                results["errors"].append(f"Row {idx}: Email {data['email']} already exists")
                results["failed"] += 1
                continue

            new_user = User(
                code=data.get("code"),
                email=data["email"],
                full_name=data["full_name"],
                role=UserRole(data.get("role", "RESIDENT")),
                google_sub=data["email"],
                avatar_url=data.get("avatar_url"),
                specialty_code=data.get("specialty_code"),
                is_active=True,
            )
            await new_user.insert()
            await auto_create_profile(new_user.id, db)

            results["success"] += 1
            results["created_user_ids"].append(str(new_user.id))

        except Exception as e:
            results["failed"] += 1
            results["errors"].append(f"Row {idx}: {str(e)}")

    return results
