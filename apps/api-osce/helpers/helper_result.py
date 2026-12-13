from typing import List, Optional

from beanie import PydanticObjectId
from beanie.odm.utils.dump import get_dict

from ._mongo_base import BeanieBaseHelper
from models.result import BaseResult


class ResultHelper(BeanieBaseHelper[BaseResult]):
    """`results` là collection polymorphic (Settings.is_root=True): TheoryResult/InterviewResult
    đều nằm chung 1 collection nhưng là class con của BaseResult. Beanie chỉ trả về document
    của class con khi query qua root với with_children=True — các method generic của
    BeanieBaseHelper không truyền cờ này nên phải override lại ở đây.
    """

    def __init__(self):
        super().__init__(BaseResult)

    async def get_by_id(self, document_id) -> Optional[BaseResult]:
        document_id = self._ensure_objectid(document_id)
        return await self.model_class.get(document_id, with_children=True)

    async def get_by_attempt(self, attempt_id: PydanticObjectId) -> Optional[BaseResult]:
        return await self.model_class.find_one({"attempt_id": attempt_id}, with_children=True)

    async def list_by_session(self, session_id: PydanticObjectId) -> List[BaseResult]:
        return await self.model_class.find({"session_id": session_id}, with_children=True).to_list()

    async def save_grade_once(self, result: BaseResult) -> bool:
        fields = get_dict(result, to_db=True, exclude={"id", "revision_id"})
        update = await BaseResult.get_motor_collection().update_one(
            {"_id": result.id, "status": "PENDING"}, {"$set": fields})
        return update.modified_count == 1
