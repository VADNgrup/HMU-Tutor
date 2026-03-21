from typing import List

from beanie import PydanticObjectId

from models.osce.message import Message

class MessageHelper:
    @staticmethod
    async def add_message(new_message: Message) -> Message:
        return await new_message.create()

    @staticmethod
    async def retrieve_chat_history(session_id: str, station_id: str) -> List[Message]:
        messages = await Message.find(
            Message.session_id == PydanticObjectId(session_id),
            Message.station_id == PydanticObjectId(station_id)
        ).sort("+timestamp").to_list()
        return messages
