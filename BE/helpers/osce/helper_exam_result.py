from datetime import datetime
from typing import List, Optional, Dict, Any
from beanie import PydanticObjectId
from fastapi import HTTPException
from helpers._mongo_base import BeanieBaseHelper

from models.osce.exam_result import ExamResult
from models.osce.station import Station

class ExamResultHelper(BeanieBaseHelper[ExamResult]):
    def __init__(self):
        super().__init__(ExamResult)


    async def get_all_by_userid(self, user_id: PydanticObjectId) -> Optional[List[ExamResult]]:
        return await ExamResult.find(ExamResult.user_id == user_id).to_list()
        
    