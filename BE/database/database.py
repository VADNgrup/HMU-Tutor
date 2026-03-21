from typing import Any, Dict, List, Union, Optional
from beanie import PydanticObjectId
from datetime import datetime
from pymongo import ReturnDocument
from datetime import datetime, timezone

from models.user.user import User
from models.osce.station import Station
from schemas.osce.station import StationUpdate
from models.osce.patient_info import PatientInfo
from models.osce.exam_session import ExamSession
from models.osce.exam_station import ExamStation
from models.osce.message import Message
from models.osce.station_result import StationResult
from models.osce.exam_result import ExamResult
from models.osce.station_result import StationResult, UserAnswer
from models.osce.exam_result import ExamResult

# ================= USER =================

async def add_user(new_user: User) -> User:
    user = await new_user.create()
    return user

async def retrieve_user(id: PydanticObjectId) -> Union[User, None]:
    return await User.get(id)


# ================= STATION =================

async def add_station(new_station: Station) -> Station:
    station = await new_station.create()
    return station

async def retrieve_stations() -> List[Station]:
    return await Station.all().to_list()

async def retrieve_station(id: PydanticObjectId) -> Union[Station, None]:
    return await Station.get(id)

async def get_random_station(limit: int) -> List[dict]:
    return await Station.aggregate([
        {"$sample": {"size": limit}}
    ]).to_list(length=limit)

async def retrieve_stations_by_patient_info(patient_info_id: PydanticObjectId) -> List[Station]:
    return await Station.find(Station.patient_info_id == patient_info_id).to_list()

async def retrieve_stations_by_list_patient_info(patient_info_ids: List[PydanticObjectId]) -> List[Station]:
    all_stations = await Station.find({
        "patient_info_id": {"$in": patient_info_ids}
    }).to_list()
    stations_by_patient = {str(pid): [] for pid in patient_info_ids}
    for station in all_stations:
        stations_by_patient[str(station.patient_info_id)].append(station)
    return stations_by_patient

async def update_station(patient_id: PydanticObjectId, station_id: PydanticObjectId, update_data: StationUpdate) -> Optional[Station]:
    station = await Station.get(station_id)
    
    if not station or station.patient_info_id != patient_id:
        return None
    
    raw_dict = update_data.model_dump(exclude_unset=True)
    clean_dict = {k: v for k, v in raw_dict.items() if v is not None}
    if not clean_dict:
        return station
        
    await station.update({"$set": clean_dict})
    return await Station.get(station_id)

async def delete_station(station_id: PydanticObjectId) -> bool:
    station = await Station.get(station_id)

    if not station:
        return False

    await station.delete()
    return True
# ================= PATIENT INFO =================

async def add_patient_info(new_patient: PatientInfo) -> PatientInfo:
    return await new_patient.create()

async def retrieve_patient_info(id: PydanticObjectId) -> Union[PatientInfo, None]:
    patient = await PatientInfo.get(id) 
    if not patient:
        return None
        
    stations = await Station.find({"patient_info_id": id}).to_list()
    
    stations_summary = []
    for st in stations:
        stations_summary.append({
            "station_id": str(st.id), 
            "station_name": st.name
        })
        
    patient_dict = patient.model_dump(by_alias=True)
    patient_dict["id"] = str(patient.id) 
    patient_dict["stations_list"] = stations_summary 
    
    return patient_dict


async def update_patient_info_data(patient_id: PydanticObjectId, update_data: Dict[str, Any]) -> Optional[PatientInfo]:
    patient = await PatientInfo.get(patient_id)
    if not patient:
        return None
    
    raw_dict = update_data.model_dump(exclude_unset=True)
    clean_dict = {k: v for k, v in raw_dict.items() if v is not None}
    if not clean_dict:
        return patient
    
    await patient.update({"$set": clean_dict})
    return await PatientInfo.get(patient_id)

async def get_random_patient_info(limit: int) -> Optional[PatientInfo]:
    return await PatientInfo.aggregate([
        {"$sample": {"size": limit}}
    ]).to_list()

async def delete_patient_info(id: PydanticObjectId) -> bool:
    patient = await PatientInfo.get(id)

    if not patient:
        return False

    await patient.delete()
    return True

# ================= EXAM SESSION =================

async def add_exam_session(new_session: ExamSession) -> ExamSession:
    return await new_session.create()

async def retrieve_exam_session(id: PydanticObjectId) -> Union[ExamSession, None]:
    return await ExamSession.get(id)

async def update_exam_session_data(id: PydanticObjectId, data: dict) -> Union[bool, ExamSession]:
    des_body = {k: v for k, v in data.items() if v is not None}
    update_query = {"$set": des_body}
    
    session = await ExamSession.get(id)
    if session:
        await session.update(update_query)
        return session
    return False

# ================= EXAM STATION =================
async def create_exam_stations(patients: List[PatientInfo]) -> int:
    await ExamStation.insert_many(patients)
    return len(patients)

async def retrieve_exam_station(session_id: PydanticObjectId, station_number: int) -> Optional[ExamStation]:
    return await ExamStation.find_one(
        ExamStation.session_id == session_id,
        ExamStation.station_number == station_number
    )

async def get_exam_station_by_id(station_id: PydanticObjectId) -> Optional[ExamStation]:
    return await ExamStation.get(station_id)

async def get_stations_by_session_ids(session_ids: List[PydanticObjectId]) -> List[ExamStation]:
    return await ExamStation.find({"session_id": {"$in": session_ids}}).to_list()

async def update_exam_station(session_id: PydanticObjectId, station_number: int, update_data: dict) -> Optional[ExamStation]:
    exam_station = await ExamStation.find_one(
        ExamStation.session_id == session_id,
        ExamStation.station_number == station_number
    )

    if not exam_station:
        return None
    
    data = {k: v for k, v in update_data.items() if v is not None}

    await exam_station.update({"$set": data})
    return exam_station

    
# ================= MESSAGE =================

async def add_message(new_message: Message) -> Message:
    return await new_message.create()

async def retrieve_chat_history(session_id: str, station_id: str) -> List[Message]:
    messages = await Message.find(
        Message.session_id == PydanticObjectId(session_id),
        Message.station_id == PydanticObjectId(station_id)
    ).sort("+timestamp").to_list()
    return messages

# ================= EXAM SESSION =================

async def add_exam_session(new_session: ExamSession) -> ExamSession:
    return await new_session.create()


# ================= Station Result =================

async def retrieve_station_result(session_id: PydanticObjectId, station_id: PydanticObjectId) -> Optional[StationResult]:

    return await StationResult.find_one(
        StationResult.session_id == session_id,
        StationResult.station_id == station_id
    )

async def get_all_station_results(session_id: PydanticObjectId) -> List[StationResult]:
    return await StationResult.find(StationResult.session_id == session_id).to_list()

async def append_user_answer(session_id: PydanticObjectId, station_id: PydanticObjectId, answer: UserAnswer) -> Optional[StationResult]:
    station_result = await retrieve_station_result(session_id, station_id)

    if not station_result:
        return None

    if station_result.user_answer is None:
        station_result.user_answer = []

    station_result.user_answer.append(answer)

    await station_result.save()

    return station_result

async def update_station_result_evaluation(session_id: PydanticObjectId, station_id: PydanticObjectId, score: int, evaluation: str) -> Optional[StationResult]:
    station_result = await retrieve_station_result(session_id, station_id)

    if not station_result:
        return None

    station_result.score = score
    station_result.evaluation = evaluation

    await station_result.save()

    return station_result

async def create_question_station_result(session_id: PydanticObjectId, station_id: PydanticObjectId, type: str, user_answers: List[UserAnswer]) -> StationResult:
    if user_answers:
        answers = [a.model_dump() for a in user_answers]
    else:
        answers = []

    station_result = StationResult(
        session_id=session_id,
        station_id=station_id,
        type=type,
        user_answer=answers
    )

    await station_result.insert()
    return station_result

async def create_interview_station_result(session_id: PydanticObjectId, station_id: PydanticObjectId, type: str) -> StationResult:
    station_result = StationResult(
        session_id=session_id,
        station_id=station_id,
        type=type
    )

    await station_result.insert()
    return station_result

async def get_all_station_results(session_id: PydanticObjectId) -> List[StationResult]:
    return await StationResult.find(StationResult.session_id == session_id).to_list()

# ================= EXAM RESULT =================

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

async def retrieve_exam_list_result() -> List[ExamResult]:
    return await ExamResult.find().to_list()

async def retrieve_exam_result(session_id: PydanticObjectId) -> Optional[ExamResult]:
    exam_result = await ExamResult.find_one(ExamResult.session_id == session_id)
    
    station_results = await get_all_station_results(session_id)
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
    # return {
    #     "session_id": exam_result.session_id,
    #     "max_overall_score": exam_result.total_score,
    #     "overall_feedback": exam_result.overall_feedback,
    #     "stations_summary": station_summaries
    # }
    # for sr in station_results:
    #     station_info = station_map.get(str(sr.station_id))
    #     station_summaries[str(sr.station_id)] = {
    #         "station_name": station_info.name if station_info else None,
    #         "score": sr.score,
    #         "evaluation": sr.evaluation,
    #     }

    return {
        "session_id": str(exam_result.session_id),
        "user_id": str(exam_result.user_id),
        "start_at": exam_result.start_at,
        "end_at": exam_result.end_at,
        "total_score": exam_result.total_score,
        "overall_feedback": exam_result.overall_feedback,
        "stations_summary": station_summaries,
    }