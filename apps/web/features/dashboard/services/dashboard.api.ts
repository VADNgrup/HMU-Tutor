import { fetchApi } from "@/lib/api-client";
import {
  ClassListResponse,
  LearningPathStepResponse,
  LearningProfileResponse,
  SessionListResponse,
} from "../types/dashboard.types";

export async function fetchMyLearningProfile(): Promise<LearningProfileResponse | null> {
  try {
    return await fetchApi<LearningProfileResponse>("/api/v1/learning-profiles/me");
  } catch {
    return null;
  }
}

export async function fetchMyLearningPath(): Promise<LearningPathStepResponse[]> {
  try {
    return await fetchApi<LearningPathStepResponse[]>("/api/v1/learning-paths/me");
  } catch {
    return [];
  }
}

export async function fetchMyClasses(limit = 5): Promise<ClassListResponse> {
  try {
    return await fetchApi<ClassListResponse>(`/api/v1/classes?limit=${limit}`);
  } catch {
    return { classes: [], total: 0, offset: 0, limit };
  }
}

export async function fetchMyTheorySessions(limit = 5): Promise<SessionListResponse> {
  try {
    return await fetchApi<SessionListResponse>(
      `/api/v1/me/theory-test-sessions?limit=${limit}`
    );
  } catch {
    return { items: [], total: 0 };
  }
}
