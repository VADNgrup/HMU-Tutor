from typing import Optional

from beanie import PydanticObjectId
from fastapi import APIRouter, Depends

from auth.current_user import require_role
from models.enums import RecordStatus, UserRole
from schemas.video_checkpoint_station import VideoCheckpointStationCreate, VideoCheckpointStationPut
from service.crud.video_checkpoint_station_service import VideoCheckpointStationService

router = APIRouter()
service = VideoCheckpointStationService()
edit_role = require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER)


@router.post("")
async def create_station(payload: VideoCheckpointStationCreate, user=Depends(edit_role)):
    return await service.create(payload, user.id)


@router.get("", dependencies=[Depends(edit_role)])
async def list_stations(
    q: str = "",
    station_bank_id: Optional[PydanticObjectId] = None,
    status: Optional[RecordStatus] = None,
    page: int = 1,
    page_size: int = 20,
):
    return await service.list_stations(q, station_bank_id, status, page, page_size)


@router.get("/{station_id}", dependencies=[Depends(edit_role)])
async def get_station(station_id: PydanticObjectId):
    return await service.get_detail(station_id)


@router.put("/{station_id}", dependencies=[Depends(edit_role)])
async def put_station(station_id: PydanticObjectId, payload: VideoCheckpointStationPut):
    return await service.put_content(station_id, payload)


@router.post("/{station_id}/publish", dependencies=[Depends(edit_role)])
async def publish_station(station_id: PydanticObjectId):
    return await service.publish(station_id)


@router.post("/{station_id}/deactivate", dependencies=[Depends(edit_role)])
async def deactivate_station(station_id: PydanticObjectId):
    return await service.deactivate(station_id)


@router.delete("/{station_id}", dependencies=[Depends(edit_role)])
async def delete_station(station_id: PydanticObjectId):
    return await service.soft_delete(station_id)
