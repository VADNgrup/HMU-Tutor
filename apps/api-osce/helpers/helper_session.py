from typing import Any, Dict

from beanie import PydanticObjectId

from ._mongo_base import BeanieBaseHelper
from models.session import Session


class SessionHelper(BeanieBaseHelper[Session]):
    def __init__(self):
        super().__init__(Session)

    async def list_by_user(self, user_id: PydanticObjectId, page: int = 1, page_size: int = 20) -> Dict[str, Any]:
        return await self.get_list_page(
            {"user_id": user_id}, page=page, page_size=page_size, sort=[("started_at", -1)]
        )

    async def increment_score(self, session_id: PydanticObjectId, delta: float) -> None:
        session = await self.model_class.get(session_id)
        if session:
            await session.update({"$inc": {"total_score": delta}})
