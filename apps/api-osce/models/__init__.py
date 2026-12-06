from models.user import User
from models.token import RefreshToken
from models.station_bank import StationBank
from models.specialty import Specialty
from models.osce_exam import OsceExam
from models.patient_profile import PatientProfile
from models.theory_station import TheoryStation
from models.interview_station import InterviewStation
from models.rubric import Rubric
from models.session import Session
from models.station_attempt import StationAttempt
from models.message import Message
from models.result import BaseResult, TheoryResult, InterviewResult, VideoCheckpointResult, Clinical3DResult
from models.media_asset import MediaAsset
from models.video_checkpoint_station import VideoCheckpointStation
from models.clinical_3d_station import Clinical3DStation

DOCUMENT_MODELS = [
    User,
    RefreshToken,

    StationBank,
    Specialty,
    OsceExam,
    PatientProfile,
    TheoryStation,
    InterviewStation,
    VideoCheckpointStation,
    Clinical3DStation,
    Rubric,
    Session,
    StationAttempt,
    Message,
    BaseResult,
    TheoryResult,
    InterviewResult,
    VideoCheckpointResult,
    Clinical3DResult,
    MediaAsset,
]
