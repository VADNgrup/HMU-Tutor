from beanie import PydanticObjectId
from fastapi import APIRouter, Depends

from auth.current_user import require_role
from models.enums import UserRole
from schemas.patient_profile import PatientProfileCreate, PatientProfilePut
from service.crud.patient_profile_service import PatientProfileService

router = APIRouter()
service = PatientProfileService()
edit_role = require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER)


@router.post("")
async def create_profile(payload: PatientProfileCreate, user=Depends(edit_role)):
    return await service.create(payload)


@router.get("", dependencies=[Depends(edit_role)])
async def list_profiles(q: str = "", page: int = 1, page_size: int = 20):
    return await service.list_profiles(q, page, page_size)


@router.get("/{profile_id}", dependencies=[Depends(edit_role)])
async def get_profile(profile_id: PydanticObjectId):
    return await service.get_detail(profile_id)


@router.put("/{profile_id}", dependencies=[Depends(edit_role)])
async def update_profile(profile_id: PydanticObjectId, payload: PatientProfilePut):
    return await service.update(profile_id, payload)
