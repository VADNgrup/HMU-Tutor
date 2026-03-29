from beanie import Document, PydanticObjectId
from typing import List, Optional, Dict, Any
from datetime import datetime

class ExamSession(Document):
    user_id: PydanticObjectId
    stations: Optional[List[PydanticObjectId]] = None
    status: str
    current_station: Optional[int] = None
    started_time: Optional[datetime] = None
    finished_at: Optional[datetime] = None

    patient_id: PydanticObjectId
    #patients_snapshot: Dict[str, Any] = {}

    class Settings:
        name = "OSCE_Exam_sessions"
        