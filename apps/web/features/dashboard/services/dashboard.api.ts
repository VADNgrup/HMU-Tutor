import { fetchApi } from "@/lib/api-client";
import { fetchAdvisorFramework, withFrameworkMetadata } from "@/features/advisor/services/advisor.api";
import {
  ClassListResponse,
  LearningPathStepResponse,
  LearningProfileResponse,
  SessionListResponse,
} from "../types/dashboard.types";

export async function fetchMyLearningProfile(): Promise<LearningProfileResponse | null> {
  try {
    const profile = await fetchApi<LearningProfileResponse>("/api/v1/learning-profiles/me");
    const progress = Array.isArray(profile.framework_progress) ? profile.framework_progress : [];
    const results = await Promise.allSettled([...new Set(progress.map((item) => item.framework_id))].map(fetchAdvisorFramework));
    const frameworks = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
    return { ...profile, framework_progress: withFrameworkMetadata(progress, frameworks) };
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
