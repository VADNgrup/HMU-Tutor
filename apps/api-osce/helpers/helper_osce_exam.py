from datetime import datetime, timezone
from pymongo import ReturnDocument
from models.enums import RecordStatus
from models.osce_exam import OsceExam
from ._mongo_base import BeanieBaseHelper


class OsceExamHelper(BeanieBaseHelper[OsceExam]):
    def __init__(self):
        super().__init__(OsceExam)

    async def compare_and_set(self, exam_id, expected_version, changes, *, publish=False):
        updates = {**changes, "updated_at": datetime.now(timezone.utc)}
        increment = {"edit_version": 1}
        if publish:
            increment["published_revision"] = 1
        row = await self.model_class.get_motor_collection().find_one_and_update(
            {"_id": exam_id, "edit_version": expected_version, "status": {"$ne": RecordStatus.DELETED}},
            {"$set": updates, "$inc": increment}, return_document=ReturnDocument.AFTER,
        )
        return OsceExam.model_validate(row) if row else None
