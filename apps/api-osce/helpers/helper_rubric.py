from typing import List

from beanie import PydanticObjectId

from ._mongo_base import BeanieBaseHelper
from models.rubric import Rubric


class RubricHelper(BeanieBaseHelper[Rubric]):
    def __init__(self):
        super().__init__(Rubric)

    async def list_by_station(self, station_id: PydanticObjectId) -> List[Rubric]:
        return await Rubric.find({"station_id": station_id}).sort("display_order").to_list()

    async def total_max_score(self, station_id: PydanticObjectId) -> float:
        rubrics = await self.list_by_station(station_id)
        return sum(max((level.max_score for level in rubric.levels), default=0.0) for rubric in rubrics)
