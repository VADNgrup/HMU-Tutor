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
const base = "/api/v1/adaptive-mcq";
export const fetchAdaptiveTopics = () => fetchApi<AdaptiveTopic[]>(`${base}/topics`);
export const fetchActiveAdaptive = () => fetchApi<AdaptiveSession | null>(`${base}/sessions/active`);
export const fetchAdaptiveSession = (id: string) => fetchApi<AdaptiveSession>(`${base}/sessions/${id}`);
export const startAdaptive = (topic_codes: string[], max_questions: number, initial_difficulty: Difficulty) =>
  fetchApi<AdaptiveSession>(`${base}/sessions`, {
    method: "POST", body: JSON.stringify({ topic_codes, max_questions, initial_difficulty, replace_active: true }),
  });
export const answerAdaptive = (session: AdaptiveSession, item_id: string, mcq_selected: string) =>
  fetchApi<AdaptiveSession>(`${base}/sessions/${session.id}/answers`, {
    method: "POST", body: JSON.stringify({ expected_version: session.version, item_id, mcq_selected }),
  });
