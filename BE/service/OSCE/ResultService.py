from fastapi import HTTPException

from auth.jwt_handler import decode_jwt
from schemas.osce.station_result import UserAnswerRequest, UserAnswer
from helpers.osce.helper_message import MessageHelper
from typing import List, Optional
from service.OSCE.AgentService import agent_service

from beanie import PydanticObjectId

from helpers.osce.helper_session import SessionHelper
from helpers.user.helper_user import UserHelper
from helpers.osce.helper_exam_result import ExamResultHelper
from helpers.osce.helper_station_result import StationResultHelper
from helpers.osce.helper_station import StationHelper

class ResultService:
    def __init__(self):
        self.ExamResultHelper = ExamResultHelper()
        self.StationResultHelper = StationResultHelper()
        self.StationHelper = StationHelper()
        self.MessageHelper = MessageHelper()
        self.UserHelper = UserHelper()
        self.SessionHelper = SessionHelper()

    #kiểm tra nếu user ko phải admin thì chỉ cho phép xem kết quả của user đó
    async def authorize_result_access(self, token: str, session_id: Optional[PydanticObjectId] = None):
        payload = decode_jwt(token)
        username = payload.get("user_id")

        if not username:
            raise HTTPException(status_code=403, detail="Invalid token")

        user = await self.UserHelper.get_by_username(username)
        if not user:
            raise HTTPException(status_code=403, detail="User not found")

        is_admin = user.role == "admin"
        if is_admin:
            return user, True
        
        if session_id:
            session = await self.SessionHelper.get_by_id(session_id)
            if not session:
                raise HTTPException(status_code=404, detail="Session not found")

            if session.user_id != user.id:
                raise HTTPException(status_code=403, detail="Not authorized")
            
            return user, False
                
        return user, False

    async def retrieve_exam_result(self, session_id: PydanticObjectId) -> dict:
        exam_result = await self.ExamResultHelper.get_one({"session_id": session_id})
        
        if not exam_result:
            raise HTTPException(status_code=404, detail="Exam result not found for the given session")
        
        station_results = await self.StationResultHelper.get_all({"session_id": session_id})
        
        station_ids = [sr.station_id for sr in station_results]
        stations_info = await self.StationHelper.get_all({"_id": {"$in": station_ids}})
        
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
    
    async def handle_question_answer(self, session_id: PydanticObjectId, station_id: PydanticObjectId, type: str, user_answer_requests: List[UserAnswerRequest] | None) -> None:
        if not user_answer_requests:
            user_answers = []
        else:
            user_answers = [
                UserAnswer(**ans.model_dump(), evaluation=None)
                for ans in user_answer_requests
            ]
        await self.StationResultHelper.create_question_station_result(session_id, station_id, type, user_answers)
        
        evaluation = await agent_service.mock_evaluate_station(station_id, type, user_answer_requests)

        print(evaluation)
        
        await self.StationResultHelper.update_station_result_evaluation(session_id, station_id, evaluation["score"], evaluation["evaluation"])
        
    async def handle_patient_interview(self, session_id: PydanticObjectId, station_id: PydanticObjectId, type: str) -> None:
        await self.StationResultHelper.create_interview_station_result(session_id, station_id, type)

        dialog = await self.MessageHelper.retrieve_chat_history(session_id, station_id)

        evaluation = await agent_service.mock_evaluate_station(station_id, type, dialog)

        print(evaluation)
        
        await self.StationResultHelper.update_station_result_evaluation(session_id, station_id, evaluation["score"], evaluation["evaluation"])




        