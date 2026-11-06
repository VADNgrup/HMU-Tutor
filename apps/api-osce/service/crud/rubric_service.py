from typing import List

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import InterviewStationHelper, RubricHelper
from models.rubric import Rubric
from schemas.rubric import RubricCreate, RubricPut


class RubricService:
    def __init__(self):
        self.helper = RubricHelper()
        self.station_helper = InterviewStationHelper()

    async def create(self, payload: RubricCreate) -> Rubric:
        await self._check_station(payload.station_id)
        await self._check_display_order(payload.station_id, payload.display_order)
        rubric = Rubric(**payload.model_dump())
        created = await self.helper.create(rubric)
        await self._sync_max_score(payload.station_id)
        return created

    async def update(self, rubric_id: PydanticObjectId, payload: RubricPut) -> Rubric:
        rubric = await self._get_or_404(rubric_id)
        old_station_id = rubric.station_id
        await self._check_station(payload.station_id)
        await self._check_display_order(payload.station_id, payload.display_order, rubric_id)
        update_data = payload.model_dump()
        update_data["station_id"] = payload.station_id
        updated = await self.helper.update(rubric_id, update_data)
        await self._sync_max_score(old_station_id)
        if payload.station_id != old_station_id:
            await self._sync_max_score(payload.station_id)
        return updated

    async def delete(self, rubric_id: PydanticObjectId) -> None:
        rubric = await self._get_or_404(rubric_id)
        await self.helper.delete(rubric_id)
        await self._sync_max_score(rubric.station_id)

    async def list_by_station(self, station_id: PydanticObjectId) -> List[Rubric]:
        await self._check_station(station_id)
        return await self.helper.list_by_station(station_id)

    async def _check_station(self, station_id: PydanticObjectId) -> None:
        station = await self.station_helper.get_by_id(station_id)
        if not station:
            raise HTTPException(status_code=404, detail="Interview station not found")

    async def _check_display_order(
        self,
        station_id: PydanticObjectId,
        display_order: int,
        rubric_id: PydanticObjectId | None = None,
    ) -> None:
        rubrics = await self.helper.list_by_station(station_id)
        duplicated = any(
            rubric.display_order == display_order and rubric.id != rubric_id
            for rubric in rubrics
        )
        if duplicated:
            raise HTTPException(status_code=409, detail="display_order already exists in this station")

    async def _sync_max_score(self, station_id: PydanticObjectId) -> None:
        max_score = await self.helper.total_max_score(station_id)
        await self.station_helper.update(station_id, {"max_score": max_score})

    async def _get_or_404(self, rubric_id: PydanticObjectId) -> Rubric:
        rubric = await self.helper.get_by_id(rubric_id)
        if not rubric:
            raise HTTPException(status_code=404, detail="Rubric not found")
        return rubric
