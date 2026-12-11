import { Clinical3DStationExamView } from "../3d_simulation/types/simulation.types";

export type OsceStationType = "VIDEO_CHECKPOINT" | "PATIENT_INTERVIEW" | "THEORY" | "CLINICAL_3D";
export type SessionStatus = "CREATED" | "IN_PROGRESS" | "FINALIZING" | "COMPLETED" | "CANCELLED";
export type SessionPurpose = "STANDARD" | "PREVIEW";
export interface ExamSummary {title: string; instruction?: string; revision: number; specialty_code: string; source?: "DRAFT" | "PUBLISHED"}
export interface SessionMetadata {
  id: string; _id: string; status: SessionStatus; initialization_state: "PREPARING" | "READY" | "FAILED";
  purpose: SessionPurpose; exam: ExamSummary | null; finished_at: string | null;
}
export interface OsceEntry {
  specialty: {code: string; name: string; major_specialty: string} | null;
  can_start: boolean; reason: string | null;
  current_session: {session_id: string; status: SessionStatus; initialization_state: SessionMetadata["initialization_state"]; purpose: SessionPurpose} | null;
}
export interface StartSessionResult {
  session_id: string; status: SessionStatus; initialization_state: SessionMetadata["initialization_state"];
  resumed: boolean; exam: ExamSummary | null; purpose: SessionPurpose; station_count: number;
}
export interface OsceHistoryItem extends SessionMetadata {
  started_at: string | null; created_at: string | null;
  total_score: number | null; max_total_score: number;
  station_count: number; station_types: OsceStationType[];
  duration_seconds?: number | null;
}
export interface OsceHistoryPage {data: OsceHistoryItem[]; total_records: number}
export interface Submission {attempt_id: string; answers: {question_id: string; answer_text: string}[]; telemetry?: object | null; video_position_seconds?: number}
export interface VideoProgress {version: number; revision: number; position_seconds: number; checkpoints: Record<string, {status: "OPEN" | "SUBMITTED" | "SKIPPED" | "EXPIRED"; opened_at: string; deadline_at: string; closed_at?: string; answer_text: string}>}
export interface VideoProgressResponse {video_progress: VideoProgress; server_time: string}

export interface VideoCheckpoint {
  id: string;
  timestamp_seconds: number;
  question_content: string;
  question_type?: string;
  time_limit_seconds?: number | null;
  score?: number;
  explanation?: string;
}

export interface TheoryQuestion {
  id: string;
  question_content: string;
  score?: number;
  explanation?: string;
  media_url?: string;
  media_asset_id?: string | null;
}

export interface PatientProfile {
  name: string;
  age: number;
  gender: "MALE" | "FEMALE" | "OTHER";
  patient_group?: string;
  description?: string;
  avt_id?: string | null;
  avatar_url?: string;
}

export interface CurrentStationData {
  status?: string;
  session_status?: string;
  attempt_id: string;
  session_id: string;
  station_type: OsceStationType;
  station_index: number;
  total_stations: number;
  title: string;
  time_limit_seconds: number;
  timer_started?: boolean;
  deadline_at?: string | null;
  instruction?: string;
  video_url?: string;
  video_duration_seconds?: number | null;
  video_progress?: VideoProgress | null;
  server_time?: string;
  checkpoints?: VideoCheckpoint[];
  patient_profile?: PatientProfile;
  theory_questions?: TheoryQuestion[];
  clinical_3d?: Clinical3DStationExamView;
  exam?: ExamSummary | null;
  purpose?: SessionPurpose;
  draft_answers?: Record<string, string>;
  initial_messages?: Array<{
    sender: "AI" | "USER";
    text: string;
    created_at?: string;
  }>;
}

export interface OsceEvaluationResult {
  session_id: string;
  total_score: number;
  max_score: number;
  pass_status?: "PASSED" | "FAILED";
  percentage?: number;
  exam?: ExamSummary | null;
  purpose?: SessionPurpose;
  mixed_exam?: boolean;
  completed_at: string;
  station_results: Array<{
    station_index: number;
    title: string;
    station_type: OsceStationType;
    attempt_status?: string;
    score: number;
    max_score: number;
    feedback?: string;
    checkpoints?: Array<{
      timestamp: string;
      question: string;
      user_answer: string;
      correct_answer: string;
      is_correct: boolean;
      score: number;
      explanation?: string;
    }>;
  }>;
}
