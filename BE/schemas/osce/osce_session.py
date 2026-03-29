from pydantic import BaseModel, Field
from typing import List, Optional
from beanie import PydanticObjectId


# ---- Response models for generate-v2 ----

class GenerateStationV2Request(BaseModel):
    mode: str = Field(..., description="'bank' or 'ai'")
    type: str = Field(..., description="'random' or 'custom'")
    # Custom fields
    patientGroup: Optional[str] = None
    gender: Optional[str] = None
    ageRange: Optional[str] = None
    language: Optional[str] = 'vi'

class StationSummaryItem(BaseModel):
    """Brief info about a station, returned in the session creation response."""
    station_id: str
    station_number: int
    name: Optional[str] = None
    type: str  # questions_answer | patient_interview | medical_advice
    time: int  # seconds

class PatientProfileResponse(BaseModel):
    name: str
    age: int
    gender: str
    avt_url: Optional[str] = None
    voice_id: Optional[str] = None
    description: Optional[str] = None

class GenerateSessionResponse(BaseModel):
    id: str
    status: str
    current_station: int
    patient_profile: PatientProfileResponse
    stations: List[StationSummaryItem]


# ---- Response model for get-current-station ----

class PresentedFindingItem(BaseModel):
    section_id: str
    type: str
    title: str
    content: str

class QuestionItem(BaseModel):
    question_id: str
    question_content: str

class CurrentStationResponse(BaseModel):
    session_id: str
    station_id: str  # The Station document ID (for message tracking)
    station_number: int
    station_type: str  # questions_answer | patient_interview | medical_advice
    station_name: Optional[str] = None
    presented_findings: Optional[List[PresentedFindingItem]] = None
    questions: Optional[List[QuestionItem]] = None
    station_status: str
    time_remaining: int
    #patient_info: Optional[PatientProfileResponse] = None
