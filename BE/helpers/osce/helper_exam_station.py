from typing import List, Optional

from helpers._mongo_base import BeanieBaseHelper
from models.osce.exam_station import ExamStation

from beanie import PydanticObjectId


class ExamStationHelper(BeanieBaseHelper[ExamStation]):
    def __init__(self):
        super().__init__(ExamStation)

    async def get_stations_by_session_ids(self, session_ids: List[PydanticObjectId]) -> List[ExamStation]:
        return await ExamStation.find({"session_id": {"$in": session_ids}}).to_list()
    
    async def retrieve_exam_station(self, session_id: PydanticObjectId, station_number: int) -> Optional[ExamStation]:
        return await ExamStation.find_one(
            ExamStation.session_id == session_id,
            ExamStation.station_number == station_number
        )

    
    async def update_exam_station(self, session_id: PydanticObjectId, station_number: int, update_data: dict) -> Optional[ExamStation]:
        exam_station = await self.get_one({
            "session_id": session_id,
            "station_number": station_number
        })

        if not exam_station:
            return None
        
        data = {k: v for k, v in update_data.items() if v is not None}

        await exam_station.update({"$set": data})
        return exam_station
