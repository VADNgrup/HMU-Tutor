from datetime import datetime, timedelta, timezone
from typing import List, Optional
from beanie import PydanticObjectId
import logging

from models.osce.exam_session import ExamSession
from fastapi import HTTPException
from models.osce.exam_station import ExamStation
from schemas.osce.exam_station import ExamStationResponse, ExamStationUpdate
from helpers.osce.helper_exam_station import ExamStationHelper

logger = logging.getLogger(__name__)
exam_station_helper = ExamStationHelper()

class ExamStationService:
    async def create_initial_exam_stations(self, session_id: PydanticObjectId, user_id: str, stations_id: List[PydanticObjectId], stations_time: List[int]) -> None:
        exam_stations = []

        for index, (station_id, time_limit) in enumerate(zip(stations_id, stations_time)):
            exam_stations.append(
                ExamStation(
                    session_id=session_id,
                    user_id=user_id,
                    station_id=station_id,
                    station_number=index,
                    status="NOT_STARTED",
                    time_limit=time_limit
                )
            )
        await exam_station_helper.create_many(exam_stations)

    
    async def get_exam_station(self, session_id: PydanticObjectId, station_number: int) -> Optional[ExamStationResponse]:
        return await exam_station_helper.get_one({
            "session_id": session_id, 
            "station_number": station_number
        })
    
    async def check_and_update_exam_station(self, session_id: PydanticObjectId, station_number: int):
        exam_station = await exam_station_helper.get_one({
            "session_id": session_id, 
            "station_number": station_number
        })

        if not exam_station:
            raise HTTPException(404, "Exam station not found")

        if exam_station.status == "NOT_STARTED":
            await exam_station_helper.update_exam_station(
                    session_id,
                    station_number,
                    {
                        "status": "IN_PROGRESS",
                        "started_at": datetime.now(timezone.utc)
                    }
                )
            
            return ExamStationUpdate(
                    station_number=station_number,
                    status="IN_PROGRESS",
                    remaining_time=exam_station.time_limit
                )
        
        if exam_station.status == "IN_PROGRESS":
            remaining_time = self.calculate_remaining_time(exam_station)
            if remaining_time <= 0:
                await exam_station_helper.update_exam_station(
                    session_id,
                    station_number,
                    {
                        "status": "TIME_OUT",
                        "finished_at": exam_station.started_at + timedelta(seconds=exam_station.time_limit)
                    }
                )

                return ExamStationUpdate(
                    station_number=station_number,
                    status="TIME_OUT",
                    remaining_time=0
                )
            return ExamStationUpdate(
                station_number=station_number,
                status="IN_PROGRESS",
                remaining_time=remaining_time
            )
        
        return ExamStationUpdate(
            station_number=station_number,
            status=exam_station.status,
            remaining_time=0
        )
        
    async def submit_exam_station(self, session_id: PydanticObjectId, station_number: int):
        exam_station = await exam_station_helper.get_one({
            "session_id": session_id, 
            "station_number": station_number
        })

        if not exam_station:
            raise HTTPException(404, "Exam station not found")
        
        if exam_station.status in ["SUBMITTED", "TIME_OUT"]:
            return ExamStationUpdate(
                station_number=station_number,
                status=exam_station.status,
                remaining_time=0
            )

        remaining_time = self.calculate_remaining_time(exam_station)

        if remaining_time <= 0:
            updated = await exam_station_helper.update_exam_station(
                session_id,
                station_number,
                {
                    "status": "TIME_OUT",
                    "finished_at": exam_station.started_at + timedelta(seconds=exam_station.time_limit)
                }
            )
        else:
            updated = await exam_station_helper.update_exam_station(
                session_id,
                station_number,
                {
                    "status": "SUBMITTED",
                    "finished_at": datetime.now(timezone.utc)
                }
            )

        return ExamStationUpdate(
                station_number=station_number,
                status=updated.status,
                remaining_time=0
            )


    def calculate_remaining_time(self, station: ExamStation) -> int:
        if not station.started_at:
            return station.time_limit        
        
        now = datetime.now(timezone.utc)
        started_at = station.started_at
        
        if started_at.tzinfo is None:
            started_at = started_at.replace(tzinfo=timezone.utc)
        
        elapse = (now - started_at).total_seconds()
        remaining = station.time_limit - int(elapse)

        return max(0, remaining)