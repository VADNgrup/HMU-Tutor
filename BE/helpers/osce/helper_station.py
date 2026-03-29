from typing import List, Optional, Union
from beanie import PydanticObjectId

from models.osce.station import Station
from helpers._mongo_base import BeanieBaseHelper

class StationHelper(BeanieBaseHelper[Station]):
    def __init__(self):
        super().__init__(Station)

    async def get_stations_by_ids(self, stationIds: List[PydanticObjectId]) -> List[Station]:
        if not stationIds:
            return []
        stations = await Station.find({"_id": {"$in": stationIds}}).to_list()
        return stations

    async def get_stations_by_patientid(self, patient_info_id: PydanticObjectId) -> List[Station]:
        stations = await Station.find({"patient_info_id": patient_info_id}).to_list()
        return stations

    async def get_stations_by_list_patient_info(self, patient_info_ids: List[PydanticObjectId]) -> List[Station]:
        all_stations = await Station.find({
            "patient_info_id": {"$in": patient_info_ids}
        }).to_list()
        stations_by_patient = {str(pid): [] for pid in patient_info_ids}
        for station in all_stations:
            stations_by_patient[str(station.patient_info_id)].append(station)
        return stations_by_patient
 