import { fetchApi } from "@/lib/api-client";
import {
  LearningProfileResponse,
  LearningPathStepResponse,
  MultiAgentConsultRequest,
  MultiAgentConsultResponse,
  ChatSessionResponse,
  SessionMessageListResponse,
} from "../types/advisor.types";
import { TheoryTestSession } from "@/features/dashboard/types/dashboard.types";
import type { FrameworkProgress } from "@/features/dashboard/types/dashboard.types";

export interface SessionListResponse {
  items: TheoryTestSession[];
  total: number;
  offset: number;
  limit: number;
}

const ADVISOR_BASE_URL =
  `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/api/v1/advisor`;

async function fetchAdvisor(url: string, options: RequestInit = {}) {
  const response = await fetch(url, { ...options, credentials: "include" });
  if (response.status === 401 && typeof window !== "undefined") {
    window.location.href = "/";
  }
  return response;
}

export async function fetchMyLearningProfile(): Promise<LearningProfileResponse> {
  return await fetchApi<LearningProfileResponse>("/api/v1/learning-profiles/me");
}

export async function fetchAdvisorFramework(id: string) {
  return await fetchApi<{
    id: string; code: string; name: string; version: number;
    domain_competencies: Array<{ code: string; name: string; competencies: Array<{ code: string; name: string }> }>;
  }>(`/api/v1/training/competency-frameworks/${id}`);
}

export function withFrameworkMetadata(progress: FrameworkProgress[], frameworks: Awaited<ReturnType<typeof fetchAdvisorFramework>>[]) {
  return progress.map((item) => {
    const framework = frameworks.find((definition) => definition.id === item.framework_id && definition.version === item.framework_version);
    return {
      ...item,
      framework_name: framework?.name ?? item.framework_name,
      framework_code: framework?.code ?? item.framework_code,
      domain_competencies: item.domain_competencies?.map((domain) => {
        const domainDef = framework?.domain_competencies.find((definition) => definition.code === domain.domain_code);
        return {
          ...domain,
          domain_name: domainDef?.name ?? domain.domain_name,
          competencies: domain.competencies?.map((comp) => {
            const compDef = domainDef?.competencies?.find((c) => c.code === comp.competency_code);
            return {
              ...comp,
              competency_name: compDef?.name ?? comp.competency_name,
            };
          }),
        };
      }),
    };
  });
}

export async function fetchMyLearningPath(): Promise<LearningPathStepResponse[]> {
  return await fetchApi<LearningPathStepResponse[]>("/api/v1/learning-paths/me");
}

export async function fetchMyCurriculumRoadmap(specialtyCode?: string): Promise<import("../types/advisor.types").LongTermCurriculumPathResponse | null> {
  const query = specialtyCode ? `?specialty_code=${specialtyCode}` : "";
  return await fetchApi<import("../types/advisor.types").LongTermCurriculumPathResponse | null>(
    `/api/v1/learning-paths/curriculum/me${query}`
  );
}

export async function fetchMyLongTermCurriculumPath(
  specialtyCode?: string,
  withAi: boolean = false
): Promise<import("../types/advisor.types").LongTermCurriculumPathResponse | null> {
  const params = new URLSearchParams();
  if (specialtyCode) params.set("specialty_code", specialtyCode);
  if (withAi) params.set("with_ai", "true");
  const query = params.toString() ? `?${params.toString()}` : "";
  return await fetchApi<import("../types/advisor.types").LongTermCurriculumPathResponse | null>(
    `/api/v1/learning-paths/curriculum/me${query}`
  );
}

export async function fetchUserLongTermCurriculumPath(
  userId: string,
  specialtyCode?: string,
  withAi: boolean = false
): Promise<import("../types/advisor.types").LongTermCurriculumPathResponse | null> {
  const params = new URLSearchParams();
  if (specialtyCode) params.set("specialty_code", specialtyCode);
  if (withAi) params.set("with_ai", "true");
  const query = params.toString() ? `?${params.toString()}` : "";
  return await fetchApi<import("../types/advisor.types").LongTermCurriculumPathResponse | null>(
    `/api/v1/learning-paths/curriculum/user/${encodeURIComponent(userId)}${query}`
  );
}

export async function fetchMyTheorySessions(): Promise<SessionListResponse> {
  return await fetchApi<SessionListResponse>("/api/v1/me/theory-test-sessions?limit=50");
}

export async function getOrCreateAdvisorSession(
  userId: string
): Promise<ChatSessionResponse> {
  const res = await fetchAdvisor(
    `${ADVISOR_BASE_URL}/sessions?user_id=${encodeURIComponent(userId)}`
  );
  if (!res.ok) {
    throw new Error(`Failed to get session: ${res.status}`);
  }
  return await res.json();
}

export async function listUserAdvisorSessions(
  userId: string
): Promise<{ sessions: ChatSessionResponse[]; count: number }> {
  const res = await fetchAdvisor(
    `${ADVISOR_BASE_URL}/sessions/list?user_id=${encodeURIComponent(userId)}`
  );
  if (!res.ok) {
    return { sessions: [], count: 0 };
  }
  return await res.json();
}

export async function createNewAdvisorSession(
  userId: string,
  title?: string
): Promise<ChatSessionResponse> {
  const res = await fetchAdvisor(`${ADVISOR_BASE_URL}/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_id: userId,
      title: title || "Tư vấn lâm sàng mới",
    }),
  });
  if (!res.ok) {
    throw new Error(`Failed to create session: ${res.status}`);
  }
  return await res.json();
}

export async function renameAdvisorSession(
  sessionId: string,
  title: string
): Promise<{ status: string; session_id: string; title: string }> {
  const res = await fetchAdvisor(`${ADVISOR_BASE_URL}/sessions/${sessionId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) {
    throw new Error(`Failed to rename session: ${res.status}`);
  }
  return await res.json();
}

export async function deleteAdvisorSession(
  sessionId: string
): Promise<{ status: string; session_id: string }> {
  const res = await fetchAdvisor(`${ADVISOR_BASE_URL}/sessions/${sessionId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(`Failed to delete session: ${res.status}`);
  }
  return await res.json();
}

export async function listAdvisorSessionMessages(
  sessionId: string
): Promise<SessionMessageListResponse> {
  const res = await fetchAdvisor(
    `${ADVISOR_BASE_URL}/sessions/${sessionId}/messages`
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch messages: ${res.status}`);
  }
  return await res.json();
}

export async function consultAdvisorAgent(
  payload: MultiAgentConsultRequest
): Promise<MultiAgentConsultResponse> {
  const res = await fetchAdvisor(`${ADVISOR_BASE_URL}/orchestrator/consult`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Advisor service returned ${res.status}: ${errorBody}`);
  }

  return await res.json();
}

export interface AdvisorStreamCallbacks {
  onStatus?: (status: string) => void;
  onContext?: (context: {
    graph_relations?: import("../types/advisor.types").GraphRelationItem[];
    database_chunks?: import("../types/advisor.types").DatabaseChunkCitation[];
    web_sources?: any[];
    third_party_mcp?: any;
  }) => void;
  onDelta?: (delta: string) => void;
  onDone?: (response: MultiAgentConsultResponse) => void;
  onError?: (error: Error) => void;
}

export async function streamAdvisorConsult(
  payload: MultiAgentConsultRequest,
  callbacks: AdvisorStreamCallbacks
): Promise<void> {
  const res = await fetchAdvisor(`${ADVISOR_BASE_URL}/orchestrator/consult`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({ ...payload, stream: true }),
  });

  if (!res.ok) {
    const errorBody = await res.text();
    const err = new Error(`Advisor service returned ${res.status}: ${errorBody}`);
    callbacks.onError?.(err);
    throw err;
  }

  if (!res.body) {
    const err = new Error("Response body is null");
    callbacks.onError?.(err);
    throw err;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let currentEvent = "";
  let currentData = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const rawLine of lines) {
      const line = rawLine.replace(/\r$/, "");
      if (line.trim() === "") {
        if (currentEvent && currentData) {
          try {
            const parsed = JSON.parse(currentData);
            if (currentEvent === "status") {
              const statusText = typeof parsed === "string" ? parsed : (parsed.status || parsed.message || JSON.stringify(parsed));
              callbacks.onStatus?.(statusText);
            } else if (currentEvent === "context") {
              callbacks.onContext?.(parsed);
            } else if (currentEvent === "delta") {
              const deltaText = typeof parsed === "object" && parsed !== null && "content" in parsed ? parsed.content : (typeof parsed === "string" ? parsed : String(parsed));
              callbacks.onDelta?.(deltaText);
            } else if (currentEvent === "done") {
              callbacks.onDone?.(parsed);
            } else if (currentEvent === "error") {
              callbacks.onError?.(new Error(parsed.message || "Unknown error"));
            }
          } catch {
            if (currentEvent === "status") {
              callbacks.onStatus?.(currentData);
            } else if (currentEvent === "delta") {
              callbacks.onDelta?.(currentData);
            }
          }
        }
        currentEvent = "";
        currentData = "";
        continue;
      }

      if (line.startsWith("event:")) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        const d = line.slice(5).replace(/^\s/, "");
        currentData = currentData ? currentData + "\n" + d : d;
      }
    }
  }
}
