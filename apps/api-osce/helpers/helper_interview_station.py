from typing import Any, Dict, Optional

from beanie import PydanticObjectId

from ._mongo_base import BeanieBaseHelper
from models.interview_station import InterviewStation
from models.enums import RecordStatus


class InterviewStationHelper(BeanieBaseHelper[InterviewStation]):
    SEARCH_FIELDS = ["title"]

    def __init__(self):
        super().__init__(InterviewStation)

    async def list_stations(
        self,
        search_text: str = "",
        station_bank_id: Optional[PydanticObjectId] = None,
        status: Optional[RecordStatus] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Dict[str, Any]:
        filter_dict: Dict[str, Any] = {}
        if station_bank_id is not None:
            filter_dict["station_bank_id"] = station_bank_id
        if status is not None:
            filter_dict["status"] = status

        return await self.search(
            search_text=search_text,
            search_fields=self.SEARCH_FIELDS,
            filter_dict=filter_dict,
            page=page,
            page_size=page_size,
        )
