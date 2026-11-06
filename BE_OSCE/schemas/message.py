from datetime import datetime
from typing import List, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel

from models.enums import MessageContentType, MessageSender


class MessageAudioView(BaseModel):
    media_asset_id: PydanticObjectId
    transcript: str


class MessageItemView(BaseModel):
    id: PydanticObjectId
    sequence: int
    sender: MessageSender
    message_type: MessageContentType
    text: Optional[str] = None
    audio: Optional[MessageAudioView] = None
    created_at: datetime


class MessagePageView(BaseModel):
    attempt_id: PydanticObjectId
    items: List[MessageItemView]
    has_more: bool
    next_after_sequence: Optional[int] = None
