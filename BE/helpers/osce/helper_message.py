from typing import List
from helpers._mongo_base import BeanieBaseHelper
from beanie import PydanticObjectId

from models.osce.message import Message

class MessageHelper(BeanieBaseHelper[Message]):
    def __init__(self):
        super().__init__(Message)

    async def retrieve_chat_history(self, session_id: str, station_id: str) -> List[Message]:
        messages = await Message.find(
            Message.session_id == PydanticObjectId(session_id),
            Message.station_id == PydanticObjectId(station_id)
        ).sort("+timestamp").to_list()
        return messages
