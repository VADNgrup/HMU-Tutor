from datetime import datetime
from typing import Dict, List, Optional
import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field
from models.enums import RecordStatus


class SocketFeedbackConfig(BaseModel):
    audio_asset_id: Optional[PydanticObjectId] = None
    animation_clip: Optional[str] = None
    vfx_type: Optional[str] = None
    haptic: bool = False


class StationSocketItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: PydanticObjectId = Field(default_factory=PydanticObjectId, alias="_id")
    socket_id: str
    label: str
    interaction_type: str = "PROXIMITY"
    tolerance_radius_m: float = 0.05
    required_duration_seconds: Optional[float] = None
    required_angle_deg: Optional[List[float]] = None
    required_frequency: Optional[List[float]] = None
    weight: float = 1.0
    feedback: SocketFeedbackConfig = Field(default_factory=SocketFeedbackConfig)


class StationToolItem(BaseModel):
    id: str
    name: str
    icon: Optional[str] = None
    model_asset_id: Optional[PydanticObjectId] = None
    interaction_type: str = "PROXIMITY"


class CameraPresetItem(BaseModel):
    name: str
    position: List[float]
    target: List[float]


class ReasoningQuestionItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: PydanticObjectId = Field(default_factory=PydanticObjectId, alias="_id")
    question_content: str
    accepted_keywords: List[str] = Field(default_factory=list)
    rubric_criteria: Optional[str] = None
    max_score: float = 2.0


class TelemetryRuleConfig(BaseModel):
    enforce_order: bool = False
    expected_order: List[str] = Field(default_factory=list)
    passing_threshold_score: float = 5.0
    weights: Dict[str, float] = Field(default_factory=dict)


class Clinical3DStation(Document):
    station_bank_id: PydanticObjectId
    status: RecordStatus = RecordStatus.INACTIVE
    station_code: Optional[str] = None
    title: str
    specialty: str = "Nội khoa"
    time_limit: int = 300
    instruction: Optional[str] = None

    bundle_entry_asset_id: Optional[PydanticObjectId] = None
    bundle_prefix: Optional[str] = None
    model_asset_id: Optional[PydanticObjectId] = None
    surface_mesh_name: str = "PatientSurface"
    camera_presets: List[CameraPresetItem] = Field(default_factory=list)
    tools: List[StationToolItem] = Field(default_factory=list)
    sockets: List[StationSocketItem] = Field(default_factory=list)
    telemetry_rules: TelemetryRuleConfig = Field(default_factory=TelemetryRuleConfig)
    reasoning_questions: List[ReasoningQuestionItem] = Field(default_factory=list)

    created_by: Optional[PydanticObjectId] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_clinical_3d_stations"
        indexes = [
            pymongo.IndexModel([("station_bank_id", 1), ("status", 1)]),
            pymongo.IndexModel([("model_asset_id", 1)]),
        ]
