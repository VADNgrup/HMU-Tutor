from datetime import datetime
from typing import Optional

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field

from models.enums import MessageContentType, MessageSender


class MessageAudio(BaseModel):
    media_asset_id: PydanticObjectId
    transcript: str


class Message(Document):
    attempt_id: PydanticObjectId
    sequence: int

    sender: MessageSender
    message_type: MessageContentType

    text: Optional[str] = None
    audio: Optional[MessageAudio] = None

    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_messages"
        indexes = [
            pymongo.IndexModel([("attempt_id", 1), ("sequence", 1)], unique=True),
        ]
