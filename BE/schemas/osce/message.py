from pydantic import BaseModel
from beanie import PydanticObjectId
from datetime import datetime
from typing import Optional


class MessageCreate(BaseModel):
    session_id: PydanticObjectId
    station_id: PydanticObjectId
    sender: str
    recipient: str
    messageType: str
    content: str
    source: Optional[str] = None


class MessageResponse(MessageCreate):
    id: PydanticObjectId
    timestamp: datetime
