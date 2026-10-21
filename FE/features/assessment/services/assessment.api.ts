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
