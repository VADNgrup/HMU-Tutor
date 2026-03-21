from typing import Optional, List
from fastapi import Body, APIRouter, HTTPException, Depends, Query
from passlib.context import CryptContext
from pydantic import BaseModel
import random

from auth.jwt_handler import sign_jwt, decode_jwt
from auth.jwt_bearer import JWTBearer
from helpers import UserHelper
from schemas.osce.schemas import User as UserSchema
from schemas.user.user import UserData, UserSignIn, UserCreate
from schemas.osce.station_result import UserAnswerRequest
from schemas.osce.schemas_osce import GenerateStationV2Request
from helpers.osce.helper_ocse_session import OSCEHelper
from service.OSCE.ExamSessionService import ExamSessionService
from service.OSCE.ExamStationService import ExamStationService
from models.osce.exam_session import ExamSession
from models.osce.message import Message
from schemas.osce.osce_session import (
    GenerateSessionResponse, StationSummaryItem, PatientProfileResponse,
    CurrentStationResponse, PresentedFindingItem, QuestionItem,
)
from beanie import PydanticObjectId
from database import database as db

router = APIRouter()
hash_helper = CryptContext(schemes=["bcrypt"], deprecated="auto")
user_helper = UserHelper()
exam_session_service = ExamSessionService()


@router.post("/generate-v2", dependencies=[Depends(JWTBearer())])
async def generate_station_v2(request: GenerateStationV2Request, token: str = Depends(JWTBearer())):
    payload = decode_jwt(token)
    username = payload.get("user_id")
    if not username:
        raise HTTPException(status_code=403, detail="Invalid token payload")

    user = user_helper.get_by_username(username)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if request.mode == "ai":
        raise HTTPException(status_code=400, detail="Tính năng AI Station Generator hiện chưa phát triển.")

    if request.mode != "bank":
        raise HTTPException(status_code=400, detail="Mode không hợp lệ.")

    try:
        # Step 1: Find matched patient profile
        profile = await OSCEHelper.get_patient_profile(request.model_dump())

        if not profile.stationIds:
            raise HTTPException(status_code=404, detail="Bệnh nhân này chưa được gán bất kỳ Station nào.")

        # Step 2: Retrieve ALL stations linked to this patient
        stations = await OSCEHelper.get_stations_for_profile(profile)
        if not stations:
            raise HTTPException(status_code=404, detail="Không tìm thấy Station nào cho bệnh nhân này.")

        stations_ids = [s.id for s in stations]
        stations_times = [s.time for s in stations]

        patients_snapshot = {
            str(profile.id): {
                "name": profile.name,
                "age": profile.age,
                "gender": profile.gender,
                "avt_url": profile.avt_url,
                "voice_id": profile.voice_id,
                "description": profile.description,
            }
        }

        # Step 3: Create ExamSession with ALL stations
        new_session = ExamSession(
            user_id=PydanticObjectId(user.id),
            stations=stations_ids,
            status="IN_PROGRESS",
            current_station=0,
            patients_snapshot=patients_snapshot,
        )
        saved_session = await db.add_exam_session(new_session)

        # Step 4: Create ExamStation entries for each station
        exam_station_srv = ExamStationService()
        await exam_station_srv.create_initial_exam_stations(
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

        profile_data = patients_snapshot[str(profile.id)]

        return GenerateSessionResponse(
            id=str(saved_session.id),
            status="IN_PROGRESS",
            current_station=1,
            patient_profile=PatientProfileResponse(**profile_data),
            stations=station_items,
        )

    except HTTPException:
        raise
    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"Error generating station: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/session/{session_id}/station", dependencies=[Depends(JWTBearer())])
async def get_current_station(session_id: PydanticObjectId):
    """Return the current station content for a given session."""
    try:
        session = await OSCEHelper.get_session(session_id)

        if session.status == "COMPLETED":
            return {"status": "COMPLETED", "session_id": str(session_id)}

        current_index = session.current_station
        current_station_id = session.stations[current_index]
        station = await OSCEHelper.get_station_by_id(current_station_id)

        # Check / update exam station timer
        exam_station_srv = ExamStationService()
        exam_station_update = await exam_station_srv.check_and_update_exam_station(session_id, current_index)

        # Resolve patient info from snapshot
        patient_info = None
        if station.patient_info_id:
            pid = str(station.patient_info_id)
            snapshot = session.patients_snapshot.get(pid)
            if snapshot:
                patient_info = PatientProfileResponse(**snapshot)

        # Build presented_findings
        findings = None
        if station.presented_findings:
            findings = [
                PresentedFindingItem(
                    section_id=f.section_id, type=f.type, title=f.title, content=f.content
                )
                for f in station.presented_findings
            ]

        # Build questions (only expose id + content, NOT expected_ans)
        questions = None
        if station.questions:
            questions = [
                QuestionItem(question_id=q.question_id, question_content=q.question_content)
                for q in station.questions
            ]

        return CurrentStationResponse(
            session_id=str(session_id),
            station_id=str(current_station_id),
            station_number=current_index + 1,
            station_status=exam_station_update.status,
            time_remaining=exam_station_update.remaining_time,
            station_type=station.type,
            station_name=station.name,
            presented_findings=findings,
            questions=questions,
            patient_info=patient_info,
        )

    except HTTPException:
        raise
    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"Error fetching current station: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


# ---- Submit current station and advance to next ----

class SubmitStationRequest(BaseModel):
    answers: Optional[List[UserAnswerRequest]] = None

@router.post("/session/{session_id}/station/submit", dependencies=[Depends(JWTBearer())])
async def submit_current_station(session_id: PydanticObjectId, body: SubmitStationRequest = Body(default=SubmitStationRequest())):
    """Submit the current station, save results, advance session to next station."""
    return await exam_session_service.submitCurrentStation(session_id, body.answers)


@router.post("/session/{session_id}/submit", dependencies=[Depends(JWTBearer())])
async def submit_current_station(session_id: PydanticObjectId, body: SubmitStationRequest = Body(default=SubmitStationRequest())):
    return await exam_session_service.submitExamSession(session_id)


# ---- Save a single chatbot message (interview / advice stations) ----

# class SaveMessageRequest(BaseModel):
#     station_id: str
#     sender: str          # "doctor" | "patient"
#     content: str
#     source: str          # "ocse-patient_interview" | "ocse-medical_advice"

# @router.post("/session/{session_id}/station/message", dependencies=[Depends(JWTBearer())])
# async def save_station_message(session_id: PydanticObjectId, body: SaveMessageRequest = Body(...)):
#     """Persist a single chat message for an interview / advice station."""
#     new_message = Message(
#         session_id=session_id,
#         station_id=PydanticObjectId(body.station_id),
#         sender=body.sender,
#         recipient="patient" if body.sender == "doctor" else "doctor",
#         messageType="chat",
#         content=body.content,
#         source=body.source,
#     )
#     saved = await db.add_message(new_message)
#     return {"id": str(saved.id), "timestamp": str(saved.timestamp)}




