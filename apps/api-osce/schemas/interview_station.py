from datetime import datetime
from typing import List, Literal, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field

from models.enums import AttemptStatus, Gender, ResultStatus, StationType
from schemas.media_asset import MediaAssetView


class InterviewStationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str = Field(min_length=1)
    specialty_code: str = Field(min_length=1)
    time_limit: int = Field(gt=0)
    patient_profile_id: PydanticObjectId
    instruction: Optional[str] = None
    opening_message: Optional[str] = None


class InterviewStationPut(InterviewStationCreate):
    pass


class PatientProfileView(BaseModel):
    name: str
    age: int
    gender: Gender
    patient_group: Optional[str] = None
    avt_id: Optional[PydanticObjectId] = None
    description: Optional[str] = None


class InterviewStationExamView(BaseModel):
    id: PydanticObjectId
    title: str
    time_limit: int
    instruction: Optional[str] = None
    patient_profile: Optional[PatientProfileView] = None


class InterviewResultItemView(BaseModel):
    ref_id: PydanticObjectId
    title: Optional[str] = None
    description: Optional[str] = None
    display_order: Optional[int] = None
    max_score: Optional[float] = None
    awarded_score: Optional[float] = None
    feedback: Optional[str] = None


class PatientProfileResultView(PatientProfileView):
    id: PydanticObjectId


class InterviewResultView(BaseModel):
    station_type: Literal[StationType.PATIENT_INTERVIEW] = StationType.PATIENT_INTERVIEW
    attempt_id: PydanticObjectId
    station_id: PydanticObjectId
    index: int
    attempt_status: AttemptStatus
    graded_at: Optional[datetime] = None
    station_title: Optional[str] = None
    status: Optional[ResultStatus] = None
    awarded_score: Optional[float] = None
    max_score: Optional[float] = None
    feedback: Optional[str] = None
    instruction: Optional[str] = None
    patient_profile: Optional[PatientProfileResultView] = None
    patient_avatar: Optional[MediaAssetView] = None
    items: List[InterviewResultItemView]
