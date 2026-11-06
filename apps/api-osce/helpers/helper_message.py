from typing import List, Optional

from beanie import PydanticObjectId

from ._mongo_base import BeanieBaseHelper
from models.message import Message


class MessageHelper(BeanieBaseHelper[Message]):
    def __init__(self):
        super().__init__(Message)

    async def list_by_attempt(self, attempt_id: PydanticObjectId) -> List[Message]:
        return await Message.find({"attempt_id": attempt_id}).sort("sequence").to_list()

    async def list_recent_by_attempt(self, attempt_id: PydanticObjectId, limit: int = 10) -> List[Message]:
        messages = await Message.find({"attempt_id": attempt_id}).sort("-sequence").limit(limit).to_list()
        return list(reversed(messages))

    async def list_page_by_attempt(
        self, attempt_id: PydanticObjectId, limit: int, after_sequence: Optional[int] = None
    ) -> List[Message]:
        filter_query = {"attempt_id": attempt_id}
        if after_sequence is not None:
            filter_query["sequence"] = {"$gt": after_sequence}
        return await Message.find(filter_query).sort("sequence").limit(limit + 1).to_list()
