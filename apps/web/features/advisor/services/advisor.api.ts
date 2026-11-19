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
  process.env.NEXT_PUBLIC_ADVISOR_API_URL || "http://localhost:8002";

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
    return { ...item, framework_name: framework?.name ?? item.framework_name, framework_code: framework?.code ?? item.framework_code,
      domain_competencies: item.domain_competencies?.map((domain) => ({ ...domain,
        domain_name: framework?.domain_competencies.find((definition) => definition.code === domain.domain_code)?.name ?? domain.domain_name,
      })),
    };
  });
}

export async function fetchMyLearningPath(): Promise<LearningPathStepResponse[]> {
  return await fetchApi<LearningPathStepResponse[]>("/api/v1/learning-paths/me");
}

export async function fetchMyTheorySessions(): Promise<SessionListResponse> {
  return await fetchApi<SessionListResponse>("/api/v1/me/theory-test-sessions?limit=50");
}

export async function getOrCreateAdvisorSession(
  userId: string
): Promise<ChatSessionResponse> {
  const res = await fetch(
    `${ADVISOR_BASE_URL}/api/v1/sessions?user_id=${encodeURIComponent(userId)}`
  );
  if (!res.ok) {
    throw new Error(`Failed to get session: ${res.status}`);
  }
  return await res.json();
}

export async function createNewAdvisorSession(
  userId: string,
  title?: string
): Promise<ChatSessionResponse> {
  const res = await fetch(`${ADVISOR_BASE_URL}/api/v1/sessions`, {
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

export async function listAdvisorSessionMessages(
  sessionId: string
): Promise<SessionMessageListResponse> {
  const res = await fetch(
    `${ADVISOR_BASE_URL}/api/v1/sessions/${sessionId}/messages`
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch messages: ${res.status}`);
  }
  return await res.json();
}

export async function consultAdvisorAgent(
  payload: MultiAgentConsultRequest
): Promise<MultiAgentConsultResponse> {
  const res = await fetch(`${ADVISOR_BASE_URL}/api/v1/orchestrator/consult`, {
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
