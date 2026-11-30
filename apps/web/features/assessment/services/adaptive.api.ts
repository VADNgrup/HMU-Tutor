import { fetchApi } from "@/lib/api-client";
import { SessionQuestionItem } from "../types/assessment.types";

export type Difficulty = "EASY" | "MEDIUM" | "HARD";
export interface AdaptiveTopic { code: string; name: string; question_count: number }
export interface AdaptiveSession {
  id: string;
  status: string;
  items: SessionQuestionItem[];
  version: number;
  max_questions: number;
  answered_count: number;
  mcq_score: number | null;
  mcq_max_score: number;
}

export interface AdaptivePracticeConfig {
  min_questions?: number;
  min_questions_per_topic?: number;
  max_questions?: number;
  default_questions?: number;
  allow_student_select_count?: boolean;
  stopping_se_threshold?: number;
  time_limit_minutes?: number;
}

const base = "/api/v1/adaptive-mcq";
export const fetchAdaptiveTopics = () => fetchApi<AdaptiveTopic[]>(`${base}/topics`);
export const fetchActiveAdaptive = () => fetchApi<AdaptiveSession | null>(`${base}/sessions/active`);
export const fetchAdaptiveSession = (id: string) => fetchApi<AdaptiveSession>(`${base}/sessions/${id}`);
export const fetchAdaptivePracticeConfig = () =>
  fetchApi<AdaptivePracticeConfig>("/api/v1/webcfg/settings/adapt-practice-config");
export const startAdaptive = (topic_codes: string[], max_questions: number) =>
  fetchApi<AdaptiveSession>(`${base}/sessions`, {
    method: "POST", body: JSON.stringify({ topic_codes, max_questions, replace_active: true }),
  });
export const answerAdaptive = (session: AdaptiveSession, item_id: string, mcq_selected: string) =>
  fetchApi<AdaptiveSession>(`${base}/sessions/${session.id}/answers`, {
    method: "POST", body: JSON.stringify({ expected_version: session.version, item_id, mcq_selected }),
  });
