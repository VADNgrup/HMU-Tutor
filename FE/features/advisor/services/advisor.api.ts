import { fetchApi } from "@/lib/api-client";
import { LearningProfileResponse, LearningPathStepResponse } from "../types/advisor.types";
import { TheoryTestSession } from "@/features/dashboard/types/dashboard.types";

export interface SessionListResponse {
  items: TheoryTestSession[];
  total: number;
  offset: number;
  limit: number;
}

export async function fetchMyLearningProfile(): Promise<LearningProfileResponse> {
  return await fetchApi<LearningProfileResponse>("/api/v1/learning-profiles/me");
}

export async function fetchMyLearningPath(): Promise<LearningPathStepResponse[]> {
  return await fetchApi<LearningPathStepResponse[]>("/api/v1/learning-paths/me");
}

export async function fetchMyTheorySessions(): Promise<SessionListResponse> {
  return await fetchApi<SessionListResponse>("/api/v1/me/theory-test-sessions?limit=50");
}
