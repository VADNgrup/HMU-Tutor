import type { CurrentStationData, OsceEvaluationResult, OsceEntry, OsceHistoryPage, SessionMetadata, StartSessionResult, Submission, VideoProgressResponse } from "../types/osce.types";

const BASE = "/api/osce";
export class OsceError extends Error {
  constructor(message: string, public status = 0, public code = "") {super(message);}
}
async function request<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${BASE}/${path}`, {method, signal, credentials: "include", cache: "no-store",
    ...(body === undefined ? {} : {headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)})});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.detail;
    const message = typeof detail === "string" ? detail : Array.isArray(detail) ? detail.map((i: {msg?: string}) => i.msg).join("; ") : detail?.message_vi;
    throw new OsceError(message || `Không thực hiện được thao tác (${response.status}).`, response.status, detail?.code || "");
  }
  return data as T;
}
export const fetchOsceEntry = (signal?: AbortSignal) => request<OsceEntry>("sessions/entry", "GET", undefined, signal);
export const fetchOsceHistory = (page: number, signal?: AbortSignal) => request<OsceHistoryPage>(`sessions?status=COMPLETED&page=${page}&page_size=5`, "GET", undefined, signal);
export const fetchOsceSession = (id: string, signal?: AbortSignal) => request<SessionMetadata>(`sessions/${id}`, "GET", undefined, signal);
export const startOsceSession = () => request<StartSessionResult>("sessions", "POST", {});
export const getWebSocketToken = async () => (await request<{access_token: string}>("api/v1/auth/ws-token")).access_token;
export const fetchQuestionMedia = async (id: string, signal?: AbortSignal) => (await request<{view_url: string}>(`media/assets/${id}/view-url`, "GET", undefined, signal)).view_url;

interface RawCurrent extends Omit<CurrentStationData, "station_index" | "total_stations"> {
  index?: number; total?: number; station?: {title?: string; time_limit?: number; instruction?: string; video_url?: string;
    checkpoints?: CurrentStationData["checkpoints"]; patient_profile?: CurrentStationData["patient_profile"]; video_duration_seconds?: number;
    questions?: CurrentStationData["theory_questions"]} & CurrentStationData["clinical_3d"];
}
export async function fetchCurrentStation(sessionId: string, signal?: AbortSignal): Promise<CurrentStationData> {
  const data = await request<RawCurrent>(`sessions/${sessionId}/current-station`, "GET", undefined, signal);
  const st = data.station;
  return {...data, session_id: sessionId, station_index: data.index || 1, total_stations: data.total || 1,
    title: st?.title || "Trạm OSCE", time_limit_seconds: st?.time_limit || 300,
    instruction: st?.instruction || "", video_url: st?.video_url || "", video_duration_seconds: st?.video_duration_seconds, checkpoints: st?.checkpoints || [],
    patient_profile: st?.patient_profile, theory_questions: st?.questions || [],
    clinical_3d: data.station_type === "CLINICAL_3D" ? st : undefined};
}
export const startStationTimer = (id: string, attemptId: string) => request<{attempt_id: string; timer_started: boolean; deadline_at: string | null; time_limit: number}>(`sessions/${id}/current-station/start-timer`, "POST", {attempt_id: attemptId});
export const saveStationDraft = (id: string, body: Submission) => request<Partial<VideoProgressResponse>>(`sessions/${id}/current-station/auto-save`, "POST", body);
export const openVideoCheckpoint = (sessionId: string, attemptId: string, checkpointId: string) => request<VideoProgressResponse>(`sessions/${sessionId}/current-station/checkpoints/${checkpointId}/open`, "POST", {attempt_id: attemptId});
export const closeVideoCheckpoint = (sessionId: string, attemptId: string, checkpointId: string, action: "SUBMIT" | "SKIP" | "TIMEOUT", answerText = "") => request<VideoProgressResponse>(`sessions/${sessionId}/current-station/checkpoints/${checkpointId}/close`, "POST", {attempt_id: attemptId, action, answer_text: answerText});
export const submitStation = (id: string, body: Submission) => request<{status: string; session_status: string}>(`sessions/${id}/current-station/submit`, "POST", body);
export const finishOsceSession = (id: string) => request<{status: string}>(`sessions/${id}/finish`, "POST");
export const cancelOsceSession = (id: string) => request<{status: string; message: string}>(`sessions/${id}/cancel`, "POST");
export const abandonOsceSession = cancelOsceSession;

interface ResultItem {timestamp_seconds?: number; question_content?: string; title?: string; answer_text?: string | null;
  accepted_answers?: string[]; is_correct?: boolean; awarded_score?: number | null; score?: number | null; explanation?: string | null; feedback?: string | null}
interface RawResult {index: number; station_title?: string; station_type: CurrentStationData["station_type"]; attempt_status?: string;
  score?: number; total_score?: number; awarded_score?: number; max_score?: number; feedback?: string; items?: ResultItem[]}
interface MixedResults {exam: SessionMetadata["exam"]; purpose: SessionMetadata["purpose"]; total_score: number; max_total_score: number; percentage: number; stations: RawResult[]}
export async function fetchOsceResult(id: string, signal?: AbortSignal): Promise<OsceEvaluationResult> {
  const data = await request<MixedResults | RawResult[]>(`sessions/${id}/results`, "GET", undefined, signal);
  const mixed = !Array.isArray(data);
  const rows = Array.isArray(data) ? data : data.stations;
  const stations = rows.map(sr => {
    const score = mixed ? Number(sr.score ?? 0) : Number(sr.total_score ?? sr.awarded_score ?? sr.items?.reduce((sum, item) => sum + Number(item.score ?? item.awarded_score ?? 0), 0) ?? 0);
    return {station_index: sr.index, title: sr.station_title || "Trạm OSCE", station_type: sr.station_type,
      attempt_status: sr.attempt_status, score, max_score: Number(sr.max_score ?? (mixed ? 0 : 10)), feedback: sr.feedback || "",
      checkpoints: (sr.items || []).map(item => ({timestamp: item.timestamp_seconds === undefined ? "" : `${Math.floor(item.timestamp_seconds / 60)}:${String(item.timestamp_seconds % 60).padStart(2, "0")}`,
        question: item.question_content || item.title || "Tiêu chí lượng giá", user_answer: item.answer_text || "Chưa trả lời",
        correct_answer: (item.accepted_answers || []).join(" / "), is_correct: Boolean(item.is_correct || (item.awarded_score ?? 0) > 0),
        score: Number(item.score ?? item.awarded_score ?? 0), explanation: item.explanation || item.feedback || ""}))};
  });
  const total = mixed ? data.total_score : stations.reduce((sum, station) => sum + station.score, 0);
  const maximum = mixed ? data.max_total_score : stations.reduce((sum, station) => sum + station.max_score, 0);
  return {session_id: id, mixed_exam: mixed, total_score: total, max_score: maximum,
    percentage: mixed ? data.percentage : (maximum ? 100 * total / maximum : 0),
    ...(mixed ? {exam: data.exam, purpose: data.purpose} : {pass_status: total >= maximum * 0.5 ? "PASSED" as const : "FAILED" as const}),
    completed_at: "", station_results: stations};
}
