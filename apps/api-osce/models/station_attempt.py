from datetime import datetime
from typing import Annotated, Literal, Optional, Union

import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field, FiniteFloat

from models.enums import AttemptStatus, StationType
from models.theory_station import TheoryStation
from models.interview_station import InterviewStation
from models.video_checkpoint_station import VideoCheckpointStation
from models.clinical_3d_station import Clinical3DStation
from models.patient_profile import PatientProfile
from models.rubric import Rubric
from models.media_asset import MediaAsset


class TheorySnapshot(BaseModel):
    station_type: Literal[StationType.THEORY] = StationType.THEORY
    station: TheoryStation


class InterviewSnapshot(BaseModel):
    station_type: Literal[StationType.PATIENT_INTERVIEW] = StationType.PATIENT_INTERVIEW
    station: InterviewStation
    patient: PatientProfile
    rubrics: list[Rubric]


class VideoSnapshot(BaseModel):
    station_type: Literal[StationType.VIDEO_CHECKPOINT] = StationType.VIDEO_CHECKPOINT
    station: VideoCheckpointStation


class ClinicalSnapshot(BaseModel):
    station_type: Literal[StationType.CLINICAL_3D] = StationType.CLINICAL_3D
    station: Clinical3DStation


class StationContentSnapshot(BaseModel):
    version: Literal[1] = 1
    station_type: StationType
    source_station_id: PydanticObjectId
    source_bank_id: PydanticObjectId
    source_time_limit: int
    specialty_code: str
    content_hash: str
    captured_at: datetime
    # MediaAsset contains storage metadata only, never signed URLs/credentials.
    assets: list[MediaAsset] = Field(default_factory=list)
    payload: Annotated[Union[TheorySnapshot, InterviewSnapshot, VideoSnapshot, ClinicalSnapshot], Field(discriminator="station_type")]


class StationAttempt(Document):
    session_id: PydanticObjectId

    station_id: PydanticObjectId
    station_type: StationType
    index: int

    time_limit: int

    status: AttemptStatus = AttemptStatus.NOT_STARTED
    timer_started: bool = True
    activated_at: Optional[datetime] = None
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    exam_position_id: Optional[str] = None
    max_score_snapshot: Optional[FiniteFloat] = Field(default=None, gt=0)
    content_snapshot: Optional[StationContentSnapshot] = None
    allocation_token: Optional[str] = None
    draft_payload: dict = Field(default_factory=dict)
    submitted_payload: Optional[dict] = None
    # None keeps attempts created before timed video playback on their original flow.
    video_progress: Optional[dict] = None

    class Settings:
        name = "OSCE_station_attempts"
        indexes = [
            pymongo.IndexModel([("session_id", 1), ("index", 1)], unique=True),
            pymongo.IndexModel([("session_id", 1), ("status", 1)]),
            pymongo.IndexModel(
                [("session_id", 1)],
                unique=True,
                partialFilterExpression={"status": "ACTIVE"},
            ),
        ]
