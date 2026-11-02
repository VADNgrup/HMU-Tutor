from datetime import datetime, timezone
from typing import List, Optional

from core.objectid import parse_object_id
from models import Specialty, User
from services.learning.profile_service import sync_profile_specialty


async def get_specialty(db, specialty_id: str) -> Optional[Specialty]:
    oid = parse_object_id(specialty_id)
    if oid is None:
        return None
    return await Specialty.get(oid)


async def get_all_specialties(db) -> List[Specialty]:
    return await Specialty.find_all().sort("major_specialty", "name").to_list()


async def assign_specialty_to_user(
    db,
    user_id: str,
    specialty_id: str,
) -> Optional[Specialty]:
    user_oid = parse_object_id(user_id)
    if user_oid is None:
        return None

    user = await User.get(user_oid)
    if not user:
        return None

    specialty = await get_specialty(db, specialty_id)
    if not specialty:
        return None

    user.specialty_code = specialty.code
    user.updated_at = datetime.now(timezone.utc)
    await user.save()
    await sync_profile_specialty(user.id, user.specialty_code)

    return specialty
