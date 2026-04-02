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
from service.OSCE.ExamSessionService import ExamSessionService
from models.osce.exam_session import ExamSession
from models.osce.message import Message
from beanie import PydanticObjectId

router = APIRouter()
hash_helper = CryptContext(schemes=["bcrypt"], deprecated="auto")
user_helper = UserHelper()
exam_session_service = ExamSessionService()


@router.post("/generate-v2", dependencies=[Depends(JWTBearer())])
async def generate_station_v2(request: GenerateStationV2Request, token: str = Depends(JWTBearer()), exam_session_service: ExamSessionService = Depends()):
    return await exam_session_service.generate_station_v2(request, token)
    

@router.get("/session/{session_id}/station", dependencies=[Depends(JWTBearer())])
async def get_current_station(session_id: PydanticObjectId, exam_session_service: ExamSessionService = Depends()):
    return await exam_session_service.getCurrentStation(session_id)

# ---- Submit current station and advance to next ----

@router.post("/session/{session_id}/station/submit", dependencies=[Depends(JWTBearer())])
async def submit_current_station(session_id: PydanticObjectId, answers: Optional[List[UserAnswerRequest]] = Body(default=None)):
    """Submit the current station, save results, advance session to next station."""
    return await exam_session_service.submitCurrentStation(session_id, answers)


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




