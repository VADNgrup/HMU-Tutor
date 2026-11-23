from datetime import datetime
from typing import Any, Dict, List, Optional
from beanie import PydanticObjectId
from pydantic import BaseModel, Field


class SocketFeedbackView(BaseModel):
    audio_url: Optional[str] = None
    animation_clip: Optional[str] = None
    vfx_type: Optional[str] = None
    haptic: bool = False


class StationSocketView(BaseModel):
    socket_id: str
    label: str
    interaction_type: str
    tolerance_radius_m: float
    required_duration_seconds: Optional[float] = None
    required_angle_deg: Optional[List[float]] = None
    required_frequency: Optional[List[float]] = None
    weight: float
    feedback: SocketFeedbackView


class StationToolView(BaseModel):
    id: str
    name: str
    icon: Optional[str] = None
    model_asset_url: Optional[str] = None
    interaction_type: str


class CameraPresetView(BaseModel):
    name: str
    position: List[float]
    target: List[float]


class EnvironmentView(BaseModel):
    model_asset_url: str
    surface_mesh_name: str
    camera_presets: List[CameraPresetView] = Field(default_factory=list)


class ReasoningQuestionView(BaseModel):
    id: str
    question_content: str
    max_score: float


class Clinical3DStationExamView(BaseModel):
    id: str
    title: str
    specialty: str
    time_limit: int
    instruction: Optional[str] = None
    environment: EnvironmentView
    tools: List[StationToolView] = Field(default_factory=list)
    sockets: List[StationSocketView] = Field(default_factory=list)
    reasoning_questions: List[ReasoningQuestionView] = Field(default_factory=list)
    bundle_url: Optional[str] = None
    station_code: Optional[str] = None


class TelemetryEventPayload(BaseModel):
    socket_id: str
    event_type: str
    timestamp_ms: int
    duration_seconds: Optional[float] = None
    distance_m: Optional[float] = None
    angle_deg: Optional[float] = None
    frequency_bpm: Optional[float] = None
    depth_cm: Optional[float] = None


class TelemetryLogPayload(BaseModel):
    session_id: str
    station_id: str
    started_at_ms: int
    ended_at_ms: Optional[int] = None
    events: List[TelemetryEventPayload] = Field(default_factory=list)
    socket_dwell_times: Dict[str, float] = Field(default_factory=dict)


class Clinical3DSubmissionPayload(BaseModel):
    answers: Dict[str, str] = Field(default_factory=dict)
    telemetry: Optional[TelemetryLogPayload] = None


class Clinical3DItemGrade(BaseModel):
    ref_id: PydanticObjectId
    is_correct: bool
    score: float
    feedback: Optional[str] = None


class Clinical3DAttemptGrade(BaseModel):
    attempt_id: PydanticObjectId
    telemetry_score: float = 0.0
    telemetry_details: List[Dict[str, Any]] = Field(default_factory=list)
    items: List[Clinical3DItemGrade] = Field(default_factory=list)


class Clinical3DResultView(BaseModel):
    attempt_id: str
    session_id: str
    index: int = 1
    station_title: Optional[str] = None
    station_type: str = "CLINICAL_3D"
    status: str
    graded_at: Optional[datetime] = None
    telemetry_score: float
    reasoning_score: float
    total_score: float
    max_score: float
    feedback: Optional[str] = None
    telemetry_details: List[Dict[str, Any]] = Field(default_factory=list)
    items: List[Dict[str, Any]] = Field(default_factory=list)


class StationUploadResponse(BaseModel):
    success: bool
    station_id: str
    station_code: str
    title: str
    specialty: str
    time_limit: int
    landmarks_detected: List[str] = Field(default_factory=list)
    asset_count: int
    total_size_bytes: int
    preview_url: str
    status: str


class StationUploadErrorResponse(BaseModel):
    success: bool = False
    error_code: str = "INGESTION_VALIDATION_FAILED"
    message: str
    details: List[str] = Field(default_factory=list)


class StationAdminItemView(BaseModel):
    id: str
    station_code: str
    title: str
    specialty: str
    time_limit: int
    landmark_count: int
    landmarks: List[str] = Field(default_factory=list)
    status: str
    has_preview: bool
    created_at: Optional[datetime] = None


class StationAdminListResponse(BaseModel):
    total: int
    page: int
    limit: int
    items: List[StationAdminItemView]


class StationPreviewSocketItem(BaseModel):
    socket_id: str
    name: str
    label: Optional[str] = None
    interaction_type: Optional[str] = "PROXIMITY"
    tolerance_radius_m: Optional[float] = None
    required_duration_seconds: Optional[float] = None


class StationPreviewToolItem(BaseModel):
    tool_id: str
    name: str
    interaction_type: Optional[str] = None


class StationPreviewResponse(BaseModel):
    station_id: str
    preview_url: str
    expires_in_seconds: int = 3600
    station_code: Optional[str] = None
    title: Optional[str] = None
    specialty: Optional[str] = None
    time_limit: Optional[int] = None
    landmarks: List[str] = Field(default_factory=list)
    sockets: List[StationPreviewSocketItem] = Field(default_factory=list)
    tools: List[StationPreviewToolItem] = Field(default_factory=list)


class StationStatusUpdateRequest(BaseModel):
    status: str
