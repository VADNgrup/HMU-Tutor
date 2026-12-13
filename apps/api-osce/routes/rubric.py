from beanie import PydanticObjectId
from fastapi import APIRouter, Depends

from auth.current_user import require_role
from models.enums import UserRole
from schemas.rubric import RubricCreate, RubricPut
from service.crud.rubric_service import RubricService

router = APIRouter()
service = RubricService()
edit_role = require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER)


@router.post("")
async def create_rubric(payload: RubricCreate, user=Depends(edit_role)):
    return await service.create(payload)


@router.get("", dependencies=[Depends(edit_role)])
async def list_rubrics(station_id: PydanticObjectId):
    return await service.list_by_station(station_id)


@router.put("/{rubric_id}", dependencies=[Depends(edit_role)])
async def update_rubric(rubric_id: PydanticObjectId, payload: RubricPut):
    return await service.update(rubric_id, payload)


@router.delete("/{rubric_id}", dependencies=[Depends(edit_role)])
async def delete_rubric(rubric_id: PydanticObjectId):
    await service.delete(rubric_id)
    return {"deleted": True}
