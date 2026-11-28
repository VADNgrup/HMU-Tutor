import { Clinical3DStationExamView } from "../3d_simulation/types/simulation.types";

export type OsceStationType = "VIDEO_CHECKPOINT" | "PATIENT_INTERVIEW" | "THEORY" | "CLINICAL_3D";

export interface VideoCheckpoint {
  id: string;
  timestamp_seconds: number;
  question_content: string;
  question_type?: string;
  score: number;
  explanation?: string;
}

export interface TheoryQuestion {
  id: string;
  question_content: string;
  score: number;
  explanation?: string;
  media_url?: string;
}

export interface PatientProfile {
  name: string;
  age: number;
  gender: "MALE" | "FEMALE";
  patient_group?: string;
  description?: string;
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
  checkpoints?: VideoCheckpoint[];
  patient_profile?: PatientProfile;
  theory_questions?: TheoryQuestion[];
  clinical_3d?: Clinical3DStationExamView;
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
  pass_status: "PASSED" | "FAILED";
  completed_at: string;
  station_results: Array<{
    station_index: number;
    title: string;
    station_type: OsceStationType;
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
