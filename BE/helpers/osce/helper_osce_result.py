from datetime import datetime
from typing import List, Optional, Dict, Any
from beanie import PydanticObjectId
from fastapi import HTTPException

from models.osce.station_result import StationResult
from models.osce.exam_result import ExamResult
from models.osce.station import Station

class ResultHelper:
    @staticmethod
    async def retrieve_station_result(session_id: PydanticObjectId, station_id: PydanticObjectId) -> Optional[StationResult]:
        return await StationResult.find_one(
            StationResult.session_id == session_id,
            StationResult.station_id == station_id
        )

    @staticmethod
    async def get_all_station_results(session_id: PydanticObjectId) -> List[StationResult]:
        return await StationResult.find(StationResult.session_id == session_id).to_list()

    @staticmethod
    async def append_user_answer(session_id: PydanticObjectId, station_id: PydanticObjectId, answer: Any) -> Optional[StationResult]:
        station_result = await ResultHelper.retrieve_station_result(session_id, station_id)

        if not station_result:
            return None

        if station_result.user_answer is None:
            station_result.user_answer = []

        station_result.user_answer.append(answer)
        await station_result.save()

        return station_result

    @staticmethod
    async def update_station_result_evaluation(session_id: PydanticObjectId, station_id: PydanticObjectId, score: int, evaluation: str) -> Optional[StationResult]:
        station_result = await ResultHelper.retrieve_station_result(session_id, station_id)

        if not station_result:
            return None

        station_result.score = score
        station_result.evaluation = evaluation
        await station_result.save()

        return station_result

    @staticmethod
    async def create_question_station_result(session_id: PydanticObjectId, station_id: PydanticObjectId, type: str, user_answers: List[Any]) -> StationResult:
        answers = [a.model_dump() for a in user_answers] if user_answers else []

        station_result = StationResult(
            session_id=session_id,
            station_id=station_id,
            type=type,
            user_answer=answers
        )

        await station_result.insert()
        return station_result

    @staticmethod
    async def create_interview_station_result(session_id: PydanticObjectId, station_id: PydanticObjectId, type: str) -> StationResult:
        station_result = StationResult(
            session_id=session_id,
            station_id=station_id,
            type=type
        )

        await station_result.insert()
        return station_result
    

    @staticmethod
    async def create_exam_result(session_id: PydanticObjectId, user_id: PydanticObjectId, start_at: datetime, end_at: datetime, total_score: int, overall_feedback: Optional[str] = None) -> ExamResult:
        exam_result = ExamResult(
            session_id=session_id,
            user_id=user_id,
            start_at=start_at,
            end_at=end_at,
            total_score=total_score,
            overall_feedback=overall_feedback
        )

        await exam_result.insert()
        return exam_result

    @staticmethod
    async def retrieve_exam_list_result() -> List[ExamResult]:
        return await ExamResult.find().to_list()

    @staticmethod
    async def retrieve_exam_result(session_id: PydanticObjectId) -> dict:
        exam_result = await ExamResult.find_one(ExamResult.session_id == session_id)
        
        if not exam_result:
            raise HTTPException(status_code=404, detail="Exam result not found for the given session")
        
        station_results = await ResultHelper.get_all_station_results(session_id)
        
        station_ids = [sr.station_id for sr in station_results]
        stations_info = await Station.find({"_id": {"$in": station_ids}}).to_list()
        
        station_map = {str(station.id): station for station in stations_info}
        
        station_summaries = []
        for sr in station_results:
            station_info = station_map.get(str(sr.station_id))
            if station_info:
                station_summaries.append({
                    "station_id": str(sr.station_id),
                    "station_name": station_info.name,
                    "score": sr.score,
                    "evaluation": sr.evaluation
                })

        return {
            "session_id": str(exam_result.session_id),
            "user_id": str(exam_result.user_id),
            "start_at": exam_result.start_at,
            "end_at": exam_result.end_at,
            "total_score": exam_result.total_score,
            "overall_feedback": exam_result.overall_feedback,
            "stations_summary": station_summaries,
        }