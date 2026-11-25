export type Position3D = [number, number, number];

export type MediaMode = "MODEL_3D" | "IMAGE_2D" | "AUDIO_ONLY";

export type TemplateInteractionType =
  | "hotspot-sequence"
  | "sequence"
  | "audio-count"
  | "image-region";

export interface TemplatePointItem {
  id: string;
  label: string;
  x: number;
  y: number;
  position3D?: Position3D | null;
  tolerance_radius_m: number;
  tolerance_radius_px: number;
}

export interface TemplateAnchorItem {
  step_id: string;
  x: number;
  y: number;
  position3D?: Position3D | null;
}

export interface TemplateRegionItem {
  id: string;
  label: string;
  vertices: [number, number][];
}

export interface SequenceStepItem {
  id: string;
  text: string;
}

export interface TemplateConfig {
  media_mode: MediaMode;
  visual_asset_id?: string | null;
  image_width?: number | null;
  image_height?: number | null;
  audio_asset_id?: string | null;
  interaction_type: TemplateInteractionType;
  hide_markers: boolean;
  prompt: string;
  points: TemplatePointItem[];
  sequence_items: SequenceStepItem[];
  sequence_anchors: TemplateAnchorItem[];
  regions: TemplateRegionItem[];
  correct_order_ids: string[];
  correct_region_ids: string[];
  expected_count?: number | null;
  count_tolerance: number;
  duration_seconds?: number | null;
  answer_explanation?: string | null;
  practice_max_score: number;
}

export interface ReasoningQuestionDraft {
  id?: string;
  question_content: string;
  accepted_keywords: string[];
  rubric_criteria?: string | null;
  max_score: number;
}

export interface TemplateStationUpsertPayload {
  station_bank_id: string;
  station_code?: string;
  title: string;
  specialty: string;
  time_limit: number;
  instruction?: string;
  template_config: TemplateConfig;
  reasoning_questions: ReasoningQuestionDraft[];
  reviewer_name?: string | null;
  status?: "ACTIVE" | "INACTIVE";
}

export interface TemplateStationDetail {
  id: string;
  station_bank_id: string;
  station_code: string;
  title: string;
  specialty: string;
  time_limit: number;
  instruction: string;
  status: string;
  reviewer_name?: string | null;
  visual_url: string;
  audio_url: string;
  template_config: TemplateConfig;
  reasoning_questions: ReasoningQuestionDraft[];
}

export interface StationBankItem {
  _id: string;
  id?: string;
  title: string;
  specialty: string;
  subject: string;
  type: string;
  description?: string | null;
}

export interface LibraryAssetItem {
  id: string;
  media_type: "MODEL_3D" | "IMAGE" | "AUDIO" | string;
  title: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  specialty: string;
  folder_label: string;
  author: string;
  license: string;
  attribution: string;
  source_url?: string | null;
  url: string;
  preview_url: string;
  usage_count: number;
  created_at?: string;
}

export interface Model3DMarker {
  id: string;
  label: string;
  position3D?: Position3D | null;
  number?: string;
  tone?: "idle" | "selected" | "correct" | "incorrect" | "anchor" | "active";
}
