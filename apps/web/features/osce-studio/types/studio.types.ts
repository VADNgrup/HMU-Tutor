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
  specialty: string | null;
  specialty_code?: string | null;
  specialty_name?: string | null;
  major_specialty?: string | null;
  mapped?: boolean;
  subject: string;
  type: string | null;
  description?: string | null;
}

export type StationKind = "THEORY" | "PATIENT_INTERVIEW" | "VIDEO_CHECKPOINT" | "CLINICAL_3D";
export const STATION_LABELS: Record<StationKind, string> = {
  THEORY: "Lý thuyết", PATIENT_INTERVIEW: "Phỏng vấn bệnh nhân", VIDEO_CHECKPOINT: "Video checkpoint", CLINICAL_3D: "Trực quan 2D/3D",
};
export const STATION_ROUTES: Record<StationKind, string> = {
  THEORY: "theory-stations", PATIENT_INTERVIEW: "interview-stations", VIDEO_CHECKPOINT: "video-checkpoint-stations", CLINICAL_3D: "clinical-3d-stations",
};
export interface SpecialtyItem { id: string; code: string; name: string; major_specialty: string }
export interface CatalogStation {
  station_id: string; station_type: StationKind; station_bank_id: string; bank_title: string;
  specialty_code: string | null; specialty_name: string | null; major_specialty: string | null;
  title: string; status: "ACTIVE" | "INACTIVE" | "DELETED"; time_limit: number; max_score: number | null;
  ready_for_exam: boolean; issues: { path: string; message_vi: string }[]; preview_asset_id: string | null;
  preview_text?: string;
  summary: { question_count?: number; rubric_count?: number; checkpoint_count?: number;
    patient?: { name: string; age: number; gender: string } | null; runtime_mode?: string; media_mode?: string | null; interaction_type?: string | null };
}
export interface CatalogPage { items: CatalogStation[]; total: number; page: number; page_size: number }
export interface StationContentPreview {
  instruction: string; opening_message: string | null; video_asset_id: string | null;
  patient: {name: string; age: number; gender: string; description: string | null} | null;
  questions: {question_content: string; score: number; accepted_answers: string[]; explanation: string | null;
    media_asset_id: string | null; timestamp_seconds: number | null}[];
  criteria: {title: string; description: string | null; levels: {min_score: number; max_score: number; description: string}[]}[];
  practice: {prompt: string; activities: string[]; answers: string[]; explanation: string | null} | null;
}
export interface ExamPosition {
  id: string; station_type: StationKind | null; selection_mode: "FIXED" | "RANDOM";
  station_id: string | null; bank_ids: string[]; time_limit_override: number | null;
}
export interface ExamDefinition { title: string; specialty_code: string | null; instruction: string; positions: ExamPosition[] }
export interface ExamValidation {
  valid: boolean; issues: {path: string; message_vi: string}[];
  availability: {position_id: string; candidate_count: number}[]; edit_version?: number;
}
export interface OsceExam {
  id: string; code: string; status: "ACTIVE" | "INACTIVE" | "DELETED";
  draft: ExamDefinition; published: ExamDefinition | null; edit_version: number; published_revision: number;
  availability: ExamValidation | null; updated_at: string; published_at: string | null;
}
export interface ExamPage { items: OsceExam[]; total: number; page: number; page_size: number }
export interface MediaChoice { id: string; original_filename: string; media_type: string; mime_type: string; size_bytes: number }
export interface QuestionDraft {
  _id: string; question_content: string; accepted_answers: string[]; score: number; explanation: string | null;
  media_asset_id?: string | null; timestamp_seconds?: number; time_limit_seconds?: number | null;
}
export interface PatientDraft {
  name: string; age: number; gender: "MALE" | "FEMALE" | "OTHER"; patient_group: string; avt_id: string | null;
  description: string; chief_complaint: string; history_of_present_illness: string; personal_history: string;
  social_history: string; family_history: string; review_of_systems: string; diagnosis: string;
}
export interface RubricDraft { _id?: string; localKey: string; title: string; description: string; display_order: number;
  levels: { min_score: number; max_score: number; description: string }[] }
export interface SourceStation {
  _id?: string; id?: string; station_bank_id: string; title: string; time_limit: number; status: string;
  theory_questions?: QuestionDraft[]; checkpoints?: QuestionDraft[]; video_asset_id?: string; video_duration_seconds?: number | null;
  patient_profile_id?: string; instruction?: string | null; opening_message?: string | null; max_score?: number;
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
