export type SpatialEventType = "PROXIMITY" | "PENETRATION" | "IMPULSE" | "ALIGNMENT";

export type VFXType = "BLOOD_FLASHBACK" | "DISINFECT_STAIN" | "SKIN_DEPRESSION" | "PUPIL_CONSTRICTION";

export interface SocketFeedback {
  audio_url?: string;
  animation_clip?: string;
  vfx_type?: VFXType;
  haptic?: boolean;
}

export interface ExtractedSocket {
  id: string;
  name: string;
  worldPosition: [number, number, number];
  worldNormal: [number, number, number];
  localPosition: [number, number, number];
}

export interface StationSocketConfig {
  socket_id: string;
  label: string;
  interaction_type: SpatialEventType;
  tolerance_radius_m: number;
  required_duration_seconds?: number;
  required_angle_deg?: [number, number];
  required_frequency?: [number, number];
  weight: number;
  feedback: SocketFeedback;
}

export interface StationToolConfig {
  id: string;
  name: string;
  icon?: string;
  model_asset_url?: string;
  interaction_type: SpatialEventType;
}

export interface CameraPreset {
  name: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface StationEnvironmentConfig {
  model_asset_url: string;
  surface_mesh_name: string;
  camera_presets?: CameraPreset[];
}

export interface TelemetryEvent {
  socket_id: string;
  event_type: SpatialEventType;
  timestamp_ms: number;
  duration_seconds?: number;
  distance_m?: number;
  angle_deg?: number;
  frequency_bpm?: number;
  depth_cm?: number;
}

export interface TelemetryLog {
  session_id: string;
  station_id: string;
  started_at_ms: number;
  ended_at_ms?: number;
  events: TelemetryEvent[];
  socket_dwell_times: Record<string, number>;
}

export interface Clinical3DQuestion {
  id: string;
  question_content: string;
  max_score: number;
}

export interface Clinical3DStationExamView {
  id: string;
  title: string;
  specialty: string;
  time_limit: number;
  instruction?: string;
  runtime_mode?: "CUSTOM_BUNDLE" | "DECLARATIVE_TEMPLATE";
  environment: StationEnvironmentConfig;
  tools: StationToolConfig[];
  sockets: StationSocketConfig[];
  reasoning_questions: Clinical3DQuestion[];
  bundle_url?: string;
  station_code?: string;
  template_config?: Record<string, any> | null;
}

export interface SimBridgeTelemetryPayload {
  score?: number;
  max_score?: number;
  details?: Array<{
    socket_id: string;
    label?: string;
    dwell_time?: number;
    is_passed?: boolean;
    score?: number;
  }>;
  events?: TelemetryEvent[];
  socket_dwell_times?: Record<string, number>;
}

export interface SimBridgeMessage {
  type: "SIMULATION_READY" | "SIMULATION_INIT" | "SIMULATION_TELEMETRY" | "REQUEST_FINAL_TELEMETRY" | "SIMULATION_FINAL_TELEMETRY" | "SIMULATION_DISPOSE" | "SIMULATION_EXIT";
  payload?: SimBridgeTelemetryPayload | Record<string, any>;
}

export interface ActiveInteractionState {
  currentToolId: string | null;
  activeSocketId: string | null;
  distanceToActiveSocket: number;
  penetrationDepth: number;
  penetrationAngle: number;
  impulseFrequency: number;
  isSurfaceIntersected: boolean;
  surfaceIntersectionPoint: [number, number, number] | null;
  surfaceNormal: [number, number, number] | null;
}
