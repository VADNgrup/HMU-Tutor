from fastapi import APIRouter, Depends

from auth.current_user import require_role
from models.enums import UserRole
from models.specialty import Specialty

router = APIRouter()


@router.get("", dependencies=[Depends(require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER))])
async def list_specialties():
    rows = await Specialty.find_all().sort("major_specialty", "name").to_list()
    return [{"id": str(row.id), "code": row.code, "name": row.name, "major_specialty": row.major_specialty} for row in rows]
