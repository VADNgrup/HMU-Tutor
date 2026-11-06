import { fetchApi } from "@/lib/api-client";
import {
  AdminQuestionListResponse,
  AdminQuestionItem,
  AdminTestListResponse,
  AdminTestItem,
  AdminUserItem,
  AdminClassListResponse,
  AdminClassItem,
} from "../types/admin.types";

export async function fetchAdminQuestions(limit: number = 50, offset: number = 0): Promise<AdminQuestionListResponse> {
  return await fetchApi<AdminQuestionListResponse>(`/api/v1/admin/theory/questions?limit=${limit}&offset=${offset}`);
}

export async function createAdminQuestion(payload: {
  code: string;
  content: {
    type: "MCQ" | "SA";
    stem: string;
    options?: Array<{ key: string; text: string }>;
    correct_key?: string;
    rubric_guide?: string;
  };
  is_active?: boolean;
}): Promise<AdminQuestionItem> {
  return await fetchApi<AdminQuestionItem>("/api/v1/admin/theory/questions", {
    method: "POST",
    body: JSON.stringify({
      code: payload.code,
      content: payload.content,
      is_active: payload.is_active ?? true,
    }),
  });
}

export async function deleteAdminQuestion(questionId: string): Promise<void> {
  await fetchApi<void>(`/api/v1/admin/theory/questions/${questionId}`, {
    method: "DELETE",
  });
}

export async function fetchAdminTests(limit: number = 50, offset: number = 0): Promise<AdminTestListResponse> {
  return await fetchApi<AdminTestListResponse>(`/api/v1/admin/theory/tests?limit=${limit}&offset=${offset}`);
}

export async function createAdminTest(payload: {
  code: string;
  title: string;
  topic_code: string;
  topic_name: string;
  questions: Array<{ question_id: string; max_score: number }>;
  time_limit_seconds?: number;
  is_active?: boolean;
}): Promise<AdminTestItem> {
  return await fetchApi<AdminTestItem>("/api/v1/admin/theory/tests", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      is_active: payload.is_active ?? true,
    }),
  });
}

export async function deleteAdminTest(testId: string): Promise<void> {
  await fetchApi<void>(`/api/v1/admin/theory/tests/${testId}`, {
    method: "DELETE",
  });
}

export async function fetchAdminClasses(limit: number = 50, offset: number = 0): Promise<AdminClassListResponse> {
  return await fetchApi<AdminClassListResponse>(`/api/v1/classes?limit=${limit}&offset=${offset}`);
}

export async function createAdminClass(payload: {
  name: string;
  academic_year?: string;
  specialty_code?: string;
}): Promise<AdminClassItem> {
  return await fetchApi<AdminClassItem>("/api/v1/classes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function toggleClassActive(classId: string): Promise<AdminClassItem> {
  return await fetchApi<AdminClassItem>(`/api/v1/classes/${classId}/activate`, {
    method: "PATCH",
  });
}

export async function fetchAdminUsers(): Promise<AdminUserItem[]> {
  return await fetchApi<AdminUserItem[]>("/api/v1/users/");
}

export async function updateAdminUser(userId: string, payload: Partial<AdminUserItem>): Promise<AdminUserItem> {
  return await fetchApi<AdminUserItem>(`/api/v1/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
