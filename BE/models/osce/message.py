from beanie import Document, PydanticObjectId
from datetime import datetime
from typing import Optional
from pydantic import Field

class Message(Document):
    session_id: PydanticObjectId
    station_id: PydanticObjectId
    sender: str
    recipient: str
    messageType: str
    content: str
    source: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow) 

    class Settings:
        name = "OSCE_Messages"