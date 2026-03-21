import random
from typing import List, Optional, Dict, Any, Union
from beanie import PydanticObjectId
from models.osce.patient_info import PatientInfo
from models.osce.station import Station
from models.osce.exam_session import ExamSession
from models.osce.exam_station import ExamStation
from fastapi import HTTPException


class OSCEHelper:
    @staticmethod
    async def get_patient_profile(request_data: dict) -> PatientInfo:
        # If type is random
        if request_data.get("type", "random") == "random":
            # Fetch all and return a random one
            patients = await PatientInfo.find_all().to_list()
            # Only pick profiles that actually have stationIds assigned
            valid_patients = [p for p in patients if p.stationIds]
            if not valid_patients:
                raise HTTPException(status_code=404, detail="No patient profiles with stations found.")
            return random.choice(valid_patients)
        
        # If custom, we need to match based on the provided fields
        query = {}
        
        gender = request_data.get("gender")
        if gender and gender.lower() != "random":
            query["gender"] = gender

        age_range = request_data.get("ageRange")
        if age_range and age_range.lower() != "random":
            if age_range.lower() == "young":
                query["age"] = {"$lt": 35}
            elif age_range.lower() == "middle":
                query["age"] = {"$gte": 35, "$lte": 60}
            elif age_range.lower() == "elderly":
                query["age"] = {"$gt": 60}

        patients = await PatientInfo.find(query).to_list()
        
        if not patients:
            raise HTTPException(status_code=404, detail="No matching profile found for the custom configuration.")
        
        return random.choice(patients)

    @staticmethod
    async def get_stations_for_profile(profile: PatientInfo) -> List[Station]:
        """Retrieve all Station documents linked to the patient profile's stationIds."""
        if not profile.stationIds:
            return []
        stations = await Station.find({"_id": {"$in": profile.stationIds}}).to_list()
        return stations

    @staticmethod
    async def get_session(session_id: PydanticObjectId) -> ExamSession:
        session = await ExamSession.get(session_id)
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        return session

    @staticmethod
    async def get_station_by_id(station_id: PydanticObjectId) -> Station:
        station = await Station.get(station_id)
        if not station:
            raise HTTPException(status_code=404, detail="Station not found")
        return station

    @staticmethod
    async def get_exam_station(session_id: PydanticObjectId, station_number: int) -> Optional[ExamStation]:
        return await ExamStation.find_one(
            ExamStation.session_id == session_id,
            ExamStation.station_number == station_number
        )
    
    @staticmethod
    async def create_exam_session(new_session: ExamSession) -> ExamSession:
        return await new_session.create()

    @staticmethod
    async def update_exam_session(id: PydanticObjectId, data: dict) -> Union[bool, ExamSession]:
        des_body = {k: v for k, v in data.items() if v is not None}
        update_query = {"$set": des_body}
        
        session = await ExamSession.get(id)
        if session:
            await session.update(update_query)
            return session
        return False
