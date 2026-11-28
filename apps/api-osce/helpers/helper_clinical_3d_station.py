from typing import Any, Dict, List, Optional
from beanie import PydanticObjectId
from ._mongo_base import BeanieBaseHelper
from models.enums import RecordStatus
from models.clinical_3d_station import Clinical3DStation


class Clinical3DStationHelper(BeanieBaseHelper[Clinical3DStation]):
    SEARCH_FIELDS = ["title", "specialty"]

    def __init__(self):
        super().__init__(Clinical3DStation)

    async def list_stations(
        self,
        search_text: str = "",
        station_bank_id: Optional[PydanticObjectId] = None,
        status: Optional[RecordStatus] = None,
        page: int = 1,
        page_size: int = 20,
        sort: List = None,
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
            sort=sort,
        )
