from typing import Any, Dict, List, Optional

from beanie import PydanticObjectId

from ._mongo_base import BeanieBaseHelper
from models.enums import RecordStatus
from models.video_checkpoint_station import VideoCheckpointStation


class VideoCheckpointStationHelper(BeanieBaseHelper[VideoCheckpointStation]):
    SEARCH_FIELDS = ["title"]

    def __init__(self):
        super().__init__(VideoCheckpointStation)

    async def list_stations(
        self,
        search_text: str = "",
        specialty_code: Optional[str] = None,
        status: Optional[RecordStatus] = None,
        page: int = 1,
        page_size: int = 20,
        sort: List = None,
    ) -> Dict[str, Any]:
        filter_dict: Dict[str, Any] = {}
        if specialty_code is not None:
            filter_dict["specialty_code"] = specialty_code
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
