from datetime import datetime
from typing import Dict, List, Literal, Optional
import pymongo
from beanie import Document, PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field
from models.enums import RecordStatus, StationRuntimeMode, TemplateInteractionType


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


class TemplatePointItem(BaseModel):
    id: str
    label: str
    x: float = 0.0
    y: float = 0.0
    position3D: Optional[List[float]] = None
    tolerance_radius_m: float = 0.03
    tolerance_radius_px: float = 24.0


class TemplateAnchorItem(BaseModel):
    step_id: str
    x: float = 0.0
    y: float = 0.0
    position3D: Optional[List[float]] = None


class TemplateRegionItem(BaseModel):
    id: str
    label: str
    vertices: List[List[float]] = Field(default_factory=list)


class TemplateConfig(BaseModel):
    media_mode: Literal["MODEL_3D", "IMAGE_2D", "AUDIO_ONLY"]
    visual_asset_id: Optional[PydanticObjectId] = None
    image_width: Optional[int] = None
    image_height: Optional[int] = None
    audio_asset_id: Optional[PydanticObjectId] = None
    interaction_type: TemplateInteractionType
    hide_markers: bool = False
    prompt: str
    points: List[TemplatePointItem] = Field(default_factory=list)
    sequence_items: List[Dict[str, str]] = Field(default_factory=list)
    sequence_anchors: List[TemplateAnchorItem] = Field(default_factory=list)
    regions: List[TemplateRegionItem] = Field(default_factory=list)
    correct_order_ids: List[str] = Field(default_factory=list)
    correct_region_ids: List[str] = Field(default_factory=list)
    expected_count: Optional[int] = None
    count_tolerance: int = 0
    duration_seconds: Optional[int] = None
    answer_explanation: Optional[str] = None
    practice_max_score: float = 6.0


class Clinical3DStation(Document):
    specialty_code: Optional[str] = None
    status: RecordStatus = RecordStatus.INACTIVE
    runtime_mode: StationRuntimeMode = StationRuntimeMode.CUSTOM_BUNDLE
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
    template_config: Optional[TemplateConfig] = None
    referenced_library_asset_ids: List[PydanticObjectId] = Field(default_factory=list)
    owned_asset_ids: List[PydanticObjectId] = Field(default_factory=list)
    reasoning_questions: List[ReasoningQuestionItem] = Field(default_factory=list)

    reviewer_name: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_by: Optional[PydanticObjectId] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "OSCE_clinical_3d_stations"
        indexes = [
            pymongo.IndexModel([("specialty_code", 1), ("status", 1), ("updated_at", -1), ("_id", -1)]),
            pymongo.IndexModel([("model_asset_id", 1)]),
        ]
