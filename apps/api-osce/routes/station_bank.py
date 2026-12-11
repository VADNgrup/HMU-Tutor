from typing import Optional

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends

from auth.current_user import get_current_user, require_role
from models.enums import StationType, UserRole
from schemas.station_bank import SpecialtyResponse, StationBankCreate, StationBankUpdate
from service.crud.station_bank_service import StationBankService

router = APIRouter()
service = StationBankService()
edit_role = require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER)


@router.post("", status_code=201)
async def create_bank(payload: StationBankCreate, user=Depends(edit_role)):
    return await service.create(payload, user.id)


@router.get("/config-options")
async def get_config_options():
    return await service.get_config_options()


@router.get("/specialties", response_model=list[SpecialtyResponse], dependencies=[Depends(edit_role)])
async def list_specialties():
    return await service.list_specialties()


@router.get("", dependencies=[Depends(get_current_user)])
async def list_banks(
    q: str = "",
    type: Optional[StationType] = None,
    specialty: Optional[str] = None,
    subject: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    specialty_code: Optional[str] = None,
):
    return await service.list_banks(q, type, specialty, subject, page, page_size, specialty_code)


@router.get("/{bank_id}", dependencies=[Depends(get_current_user)])
async def get_bank(bank_id: PydanticObjectId):
    return await service.get_detail(bank_id)


@router.patch("/{bank_id}", dependencies=[Depends(edit_role)])
async def update_bank(bank_id: PydanticObjectId, payload: StationBankUpdate):
    return await service.update(bank_id, payload)


@router.delete("/{bank_id}", dependencies=[Depends(edit_role)])
async def delete_bank(bank_id: PydanticObjectId):
    return await service.delete(bank_id)
