import { fetchApi } from "@/lib/api-client";
import {
  SessionDetailResponse,
  TheoryTestListResponse,
} from "../types/assessment.types";
import { SessionListResponse } from "@/features/dashboard/types/dashboard.types";

export async function fetchTheoryTests(limit = 20): Promise<TheoryTestListResponse> {
  try {
    return await fetchApi<TheoryTestListResponse>(`/api/v1/theory-tests?limit=${limit}`);
  } catch {
    return { items: [], total: 0, offset: 0, limit };
  }
}

export async function fetchMyTheorySessions(): Promise<SessionListResponse> {
  try {
    return await fetchApi<SessionListResponse>(`/api/v1/me/theory-test-sessions?limit=50`);
  } catch {
    return { items: [], total: 0 };
  }
}

export async function startTheorySession(testId: string): Promise<SessionDetailResponse> {
  return await fetchApi<SessionDetailResponse>(`/api/v1/theory-tests/${testId}/sessions`, {
    method: "POST",
  });
}

export async function fetchSessionDetail(sessionId: string): Promise<SessionDetailResponse> {
  return await fetchApi<SessionDetailResponse>(`/api/v1/theory-test-sessions/${sessionId}`);
}

export async function saveSessionAnswers(
  sessionId: string,
  version: number,
  answers: { item_id: string; user_answer: { mcq_selected?: string | null; sa_text?: string | null } }[]
): Promise<SessionDetailResponse> {
  return await fetchApi<SessionDetailResponse>(
    `/api/v1/theory-test-sessions/${sessionId}/answers`,
    {
      method: "PATCH",
      body: JSON.stringify({
        expected_version: version,
        answers,
      }),
    }
  );
}

export async function submitTheorySession(
  sessionId: string,
  version: number
): Promise<SessionDetailResponse> {
  return await fetchApi<SessionDetailResponse>(
    `/api/v1/theory-test-sessions/${sessionId}/submit`,
    {
      method: "POST",
      body: JSON.stringify({
        expected_version: version,
      }),
    }
  );
}

export async function startAdaptiveSession(
  payload: import("../types/assessment.types").AdaptiveStartPayload
): Promise<import("../types/assessment.types").AdaptiveSessionResponse> {
  return await fetchApi<import("../types/assessment.types").AdaptiveSessionResponse>(
    "/api/v1/adaptive-mcq/sessions",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function fetchAdaptiveSession(
  sessionId: string
): Promise<import("../types/assessment.types").AdaptiveSessionResponse> {
  return await fetchApi<import("../types/assessment.types").AdaptiveSessionResponse>(
    `/api/v1/adaptive-mcq/sessions/${sessionId}`
  );
}

export async function submitAdaptiveAnswer(
  sessionId: string,
  payload: import("../types/assessment.types").AdaptiveAnswerPayload
): Promise<import("../types/assessment.types").AdaptiveSessionResponse> {
  return await fetchApi<import("../types/assessment.types").AdaptiveSessionResponse>(
    `/api/v1/adaptive-mcq/sessions/${sessionId}/answers`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function fetchPublishedTopics(): Promise<import("../types/assessment.types").KnowledgeTopicOption[]> {
  try {
    const res = await fetchApi<{ items: { code: string; name: string; specialty_code?: string; status?: string }[] }>(
      "/api/v1/training/knowledge-topics?limit=100&offset=0"
    );
    return (res.items || [])
      .filter((t) => !t.status || t.status === "PUBLISHED")
      .map((t) => ({ code: t.code, name: t.name, specialty_code: t.specialty_code }));
  } catch {
    return [
      { code: "RESP-T0027", name: "Sinh lý hô hấp", specialty_code: "RESP" },
      { code: "RESP-T0028", name: "Rối loạn thông khí", specialty_code: "RESP" },
      { code: "RESP-T0030", name: "Hen phế quản", specialty_code: "RESP" },
      { code: "RESP-T0031", name: "Bệnh phổi tắc nghẽn mạn tính", specialty_code: "RESP" },
      { code: "RESP-T0017", name: "Chẩn đoán và xử trí suy hô hấp cấp", specialty_code: "RESP" },
      { code: "RESP-T0018", name: "Suy hô hấp tăng CO2 cấp ở người lớn", specialty_code: "RESP" },
    ];
  }
}
