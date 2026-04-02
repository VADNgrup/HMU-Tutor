from typing import List
from beanie import PydanticObjectId
import logging
from datetime import datetime

from auth.jwt_handler import decode_jwt
from models.osce.exam_result import ExamResult
from models.osce.exam_session import ExamSession
from fastapi import HTTPException
from schemas.osce.osce_session import (
    GenerateSessionResponse, StationSummaryItem, PatientProfileResponse,
    CurrentStationResponse, PresentedFindingItem, QuestionItem, GenerateStationV2Request
)
from schemas.osce.exam_result import ExamResultCreate
from schemas.osce.station_result import UserAnswerRequest, UserAnswer
from schemas.osce.exam_station import ExamStationUpdate
from service.OSCE.ExamStationService import ExamStationService
from service.OSCE.ResultService import ResultService

from helpers.osce.helper_patientinfo import PatientHelper
from helpers.osce.helper_exam_station import ExamStationHelper
from helpers.osce.helper_session import SessionHelper
from helpers.osce.helper_station import StationHelper
from helpers.osce.helper_exam_result import ExamResultHelper
from helpers.osce.helper_station_result import StationResultHelper
from helpers.user.helper_user import UserHelper

logger = logging.getLogger(__name__)

class ExamSessionService:
    def __init__(self):
        self.ExamStationService = ExamStationService()
        self.SessionHelper = SessionHelper()
        self.ExamStationHelper = ExamStationHelper()
        self.ResultService = ResultService()
        self.PatientHelper = PatientHelper()
        self.StationHelper = StationHelper()
        self.UserHelper = UserHelper()
        self.ExamResultHelper = ExamResultHelper()
        self.StationResultHelper = StationResultHelper()

    async def generate_station_v2(self, request: GenerateStationV2Request, token: str):
        payload = decode_jwt(token)
        username = payload.get("user_id")
        if not username:
            raise HTTPException(status_code=403, detail="Invalid token payload")

        user = await self.UserHelper.get_by_username(username)
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        if request.mode == "ai":
            raise HTTPException(status_code=400, detail="Tính năng AI Station Generator hiện chưa phát triển.")

        if request.mode != "bank":
            raise HTTPException(status_code=400, detail="Mode không hợp lệ.")

        try:
            profile = await self.PatientHelper.get_patient_profile(request.model_dump())

            if not profile.stationIds:
                raise HTTPException(status_code=404, detail="Bệnh nhân này chưa được gán bất kỳ Station nào.")

            #Đảm bảo các trạm đúng thứ tự như trong patient_info
            unordered_stations = await self.StationHelper.get_stations_by_ids(profile.stationIds)
            if not unordered_stations:
                raise HTTPException(status_code=404, detail="Không tìm thấy Station nào cho bệnh nhân này")
            
            station_map = {s.id: s for s in unordered_stations}
            stations = [station_map[_id] for _id in profile.stationIds if _id in station_map]


            stations_ids = [s.id for s in stations]
            stations_times = [s.time for s in stations]

            # patients_snapshot = {
            #     str(profile.id): {
            #         "name": profile.name,
            #         "age": profile.age,
            #         "gender": profile.gender,
            #         "avt_url": profile.avt_url,
            #         "voice_id": profile.voice_id,
            #         "description": profile.description,
            #     }
            # }

            # Step 3: Create ExamSession with ALL stations
            new_session = ExamSession(
                user_id=PydanticObjectId(user.id),
                stations=stations_ids,
                status="IN_PROGRESS",
                current_station=0,
                patient_id = profile.id,
            )
            saved_session = await self.SessionHelper.create(new_session)

            await self.ExamStationService.create_initial_exam_stations(
                saved_session.id,
                PydanticObjectId(user.id),
                stations_ids,
                stations_times,
            )

            # Step 5: Build station summary list for frontend
            station_items = []
            for idx, s in enumerate(stations):
                station_items.append(
                    StationSummaryItem(
                        station_id=str(s.id),
                        station_number=idx + 1,
                        name=s.name,
                        type=s.type,
                        time=s.time,
                    )
                )

            patient_profile = PatientProfileResponse(
                name=profile.name,
                age=profile.age,
                gender=profile.gender,
                avt_url=profile.avt_url,
                voice_id=profile.voice_id,
                description=profile.description
            )

            return GenerateSessionResponse(
                id=str(saved_session.id),
                status="IN_PROGRESS",
                current_station=1,
                patient_profile=patient_profile,
                stations=station_items
            )

        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Error generating station: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail=str(e))

    async def getSession(self, session_id: PydanticObjectId):
        try:
            session = await self.SessionHelper.get_by_id(session_id)
            if not session:
                raise HTTPException(status_code=404, detail="Session not found")
            
            return {
                "id": str(session.id),
                "session_status": session.status,
                "current_station": session.current_station + 1,
                "total_stations": len(session.stations)
            }
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Error retrieving session: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail=str(e))
    
    #lọc bỏ rubric_id
    async def build_station_response(self, session: ExamSession, exam_station: ExamStationUpdate, index: int) -> CurrentStationResponse:
        try: 
            station_id = session.stations[index]
            station = await self.StationHelper.get_by_id(station_id)

            if station.patient_info_id:
                patient_id = str(station.patient_info_id)
                # snapshot = session.patients_snapshot.get(patient_id)
                # if snapshot:
                #     patient_info = PatientProfileResponse(**snapshot)
            
            findings = None
            if station.presented_findings:
                findings = [
                    PresentedFindingItem(
                        section_id=str(f.section_id),
                        type=f.type,
                        title=f.title,
                        content=f.content
                    )
                    for f in station.presented_findings
                ]
            questions = None
            if station.questions:
                questions = [
                    QuestionItem(question_id=str(q.question_id), question_content=q.question_content)
                    for q in station.questions
                ]
            time_remaining = exam_station.remaining_time if exam_station.status == "IN_PROGRESS" else 0
            
            return CurrentStationResponse(
                session_id=str(session.id),
                station_id=str(station_id),
                station_number=index + 1,
                station_status=exam_station.status,
                time_remaining=time_remaining,
                station_type=station.type,
                station_name=station.name,
                presented_findings=findings,
                questions=questions
            )
        except Exception as e:
            logger.error(f"Error fetching current station: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail=str(e))
        
    async def getCurrentStation(self, session_id: PydanticObjectId):
        try:
            session = await self.SessionHelper.get_by_id(session_id)
            if not session:
                raise HTTPException(status_code=404, detail="Session not found")
            
            if session.status == "COMPLETED":
                return {"status": "COMPLETED", "session_id": str(session_id)}
            
            current_index = session.current_station
            current_exam_station = await self.ExamStationService.check_and_update_exam_station(session_id, current_index)

            return await self.build_station_response(session, current_exam_station, current_index)
        
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Error fetching current station: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail=str(e))

    async def submitCurrentStation(self, session_id: PydanticObjectId, answers: List[UserAnswerRequest]):
        try:
            #get và kiểm tra session
            session = await self.SessionHelper.get_by_id(session_id)
            if not session:
                raise HTTPException(status_code=404, detail="Session not found")
    
            if session.status == "COMPLETED":
                raise HTTPException(status_code=400, detail="Exam session already completed")
            
            current_index = session.current_station
            total = len(session.stations)
            if current_index >= total:
                raise HTTPException(status_code=400, detail="Exam session already completed")

            #get exam_station và check status để tránh update current_station nhiều lần 
            current_exam_station = await self.ExamStationHelper.retrieve_exam_station(session_id, session.current_station)
            if not current_exam_station:
                raise HTTPException(status_code=404,detail="Exam station not found")
            elif current_exam_station.status == "SUBMITTED":
                current_station = await self.build_station_response(session, current_exam_station, current_index)
                return {
                    "session_status": "IN_PROGRESS",
                    "station_detail": current_station.model_dump(by_alias=True)
                }
            else:
                station_id_obj = session.stations[current_index]
                station = await self.StationHelper.get_by_id(station_id_obj)
                station_type = station.type

                #xử lý logic nộp kết quả
                if station.type == "questions_answer":
                    await self.ResultService.handle_question_answer(session_id, station_id_obj, station_type, answers)

                else:
                    await self.ResultService.handle_patient_interview(session_id, station_id_obj, station_type)

                #cập nhật trạng thái của station trong session đó sang submitted/time_out
                await self.ExamStationService.submit_exam_station(session_id, current_index)

                next_index = current_index + 1
                
                #xử lý nộp trạm cuối -> nộp cả bài thi
                if next_index >= total:
                    current_exam_station = await self.ExamStationService.submit_exam_station(session_id, session.current_station)
                    if not current_exam_station:
                        raise HTTPException(404, detail="Error updating curret exam station")
                    
                    station_results = await self.StationResultHelper.get_station_results_by_session(session_id)
                    total_score = sum(result.score or 0 for result in station_results)
                    stations = await self.ExamStationHelper.get_stations_by_session_ids([session_id])
                    session_start_time = stations[0].started_at

                    # lưu kết quả cả bài thi
                    exam_result = ExamResultCreate(
                        session_id=session_id,
                        user_id=session.user_id,
                        start_at=session_start_time,
                        end_at=datetime.utcnow(),
                        total_score=total_score,
                        overall_feedback=None
                    )
                    
                    exam_result_doc = ExamResult(**exam_result.model_dump())
                    await self.ExamResultHelper.create(exam_result_doc)
                    
                    await self.SessionHelper.update(
                        session.id,
                        {"status": "COMPLETED"}
                    )

                    return {
                        "session_status": "COMPLETED",
                        "message": "Exam submitted successfully"
                    }
                
                #cập nhật trạng thái của trạm tiếp theo sang IN_PROGRESS do sẽ gửi luôn nd trạm tiếp theo 
                next_exam_station = await self.ExamStationService.check_and_update_exam_station(session_id, next_index)

                next_station = await self.build_station_response(session, next_exam_station, next_index)

                #cập nhật stt của trạm hiện tại thêm 1
                await self.SessionHelper.update(
                    session_id,
                    {
                        "current_station": next_index
                    }
                )

                return {
                    "session_status": "IN_PROGRESS",
                    "station_detail": next_station.model_dump(by_alias=True)
                }
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Error submitting station: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail="Server error")

    # async def submitExamSession(self, session_id: PydanticObjectId):
    #     try:
    #         session = await db.retrieve_exam_session(session_id)

    #         if not session:
    #             raise HTTPException(404, "Session not found")

    #         if session.status == "COMPLETED":
    #             return {
    #                 "status": "COMPLETED",
    #                 "message": "Exam already completed"
    #             }
            
    #         current_exam_station = await self.ExamStationService.submit_exam_station(session_id, session.current_station)
    #         if not current_exam_station:
    #             raise HTTPException(404, detail="Error updating curret exam station")
                    
    #         station_results = await db.get_all_station_results(session_id)
    #         total_score = sum(result.score or 0 for result in station_results)
    #         stations = await db.get_stations_by_session_ids([session_id])
    #         session_start_time = stations[0].started_at

    #         # lưu kết quả cả bài thi
    #         await db.create_exam_result(
    #             session_id=session_id,
    #             user_id=session.user_id,
    #             start_at=session_start_time,
    #             end_at=datetime.utcnow(),
    #             total_score=total_score,
    #             overall_feedback=None
    #         )
            
    #         await db.update_exam_session_data(
    #             session.id,
    #             {"status": "COMPLETED"}
    #         )

    #         return {
    #             "status": "COMPLETED",
    #             "message": "Exam submitted successfully"
    #         }
    #     except HTTPException:
    #         raise
    #     except Exception as e:
    #         logger.error(f"Error submitting station: {e}", exc_info=True)
    #         raise HTTPException(status_code=500, detail="Server error")
