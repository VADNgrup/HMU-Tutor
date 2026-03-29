from typing import List, Optional, Any
from beanie import PydanticObjectId
from helpers._mongo_base import BeanieBaseHelper

from models.osce.station_result import StationResult

class StationResultHelper(BeanieBaseHelper[StationResult]):
    def __init__(self):
        super().__init__(StationResult)

    async def get_station_results_by_session(self, session_id: PydanticObjectId) -> List[StationResult]:
        return await StationResult.find(StationResult.session_id == session_id).to_list()

    async def retrieve_station_result(self, session_id: PydanticObjectId, station_id: PydanticObjectId) -> Optional[StationResult]:
        return await StationResult.find_one(
            StationResult.session_id == session_id,
            StationResult.station_id == station_id
        )

    async def append_user_answer(self, session_id: PydanticObjectId, station_id: PydanticObjectId, answer: Any) -> Optional[StationResult]:
        station_result = await self.retrieve_station_result(session_id, station_id)

        if not station_result:
            return None

        if station_result.user_answer is None:
            station_result.user_answer = []

        station_result.user_answer.append(answer)
        await station_result.save()

        return station_result

    async def update_station_result_evaluation(self, session_id: PydanticObjectId, station_id: PydanticObjectId, score: int, evaluation: str) -> Optional[StationResult]:
        station_result = await self.retrieve_station_result(session_id, station_id)

        if not station_result:
            return None

        station_result.score = score
        station_result.evaluation = evaluation
        await station_result.save()

        return station_result

    async def create_question_station_result(self, session_id: PydanticObjectId, station_id: PydanticObjectId, type: str, user_answers: List[Any]) -> StationResult:
        answers = [a.model_dump() for a in user_answers] if user_answers else []

        station_result = StationResult(
            session_id=session_id,
            station_id=station_id,
            type=type,
            user_answer=answers
        )

        await station_result.insert()
        return station_result

    async def create_interview_station_result(self, session_id: PydanticObjectId, station_id: PydanticObjectId, type: str) -> StationResult:
        station_result = StationResult(
            session_id=session_id,
            station_id=station_id,
            type=type
        )

        await station_result.insert()
        return station_result
    
