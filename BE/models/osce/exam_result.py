from beanie import Document, PydanticObjectId
from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel

class ExamResult(Document):
    session_id: Optional[PydanticObjectId] = None
    user_id: PydanticObjectId 
    start_at: datetime
    end_at: datetime
    total_score: int
    overall_feedback: Optional[str] = None
    stations_summary: Optional[dict] = None
    
    class Settings:
        name = "Exam_results"
        
    