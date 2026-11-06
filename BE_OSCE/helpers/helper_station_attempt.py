from typing import Any, Dict, List, Optional

from beanie import PydanticObjectId

from ._mongo_base import BeanieBaseHelper
from models.station_attempt import StationAttempt
from models.enums import AttemptStatus


class StationAttemptHelper(BeanieBaseHelper[StationAttempt]):
    def __init__(self):
        super().__init__(StationAttempt)

    async def transition(
        self, attempt_id: PydanticObjectId, from_status: AttemptStatus, to_status: AttemptStatus,
        extra: Optional[Dict[str, Any]] = None,
    ) -> bool:
        update = {"status": to_status, **(extra or {})}
        result = await self.model_class.find_one({"_id": attempt_id, "status": from_status}).update({"$set": update})
        return result.modified_count > 0

    async def get_active(self, session_id: PydanticObjectId) -> Optional[StationAttempt]:
        return await self.get_one({"session_id": session_id, "status": AttemptStatus.ACTIVE})

    async def get_by_index(self, session_id: PydanticObjectId, index: int) -> Optional[StationAttempt]:
        return await self.get_one({"session_id": session_id, "index": index})

    async def list_by_session(self, session_id: PydanticObjectId) -> List[StationAttempt]:
        return await self.model_class.find({"session_id": session_id}).sort("index").to_list()
