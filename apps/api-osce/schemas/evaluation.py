from typing import Any, List

from beanie import PydanticObjectId
from pydantic import BaseModel


class SessionGradingPayload(BaseModel):
    session_id: PydanticObjectId
    attempts: List[Any]
