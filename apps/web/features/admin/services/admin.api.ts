import { fetchApi } from "@/lib/api-client";

export async function uploadMedicalImage(file: File) {
  const body = new FormData();
  body.append("file", file);
  return fetchApi<{ image_url: string }>("/api/v1/images", { method: "POST", body });
}
import {
  AdminQuestionListResponse,
  AdminQuestionItem,
  TopicCompetencyKey,
  QuestionIRT,
  QuestionDifficulty,
  AdminTestListResponse,
  AdminTestItem,
  AdminUserItem,
  AdminClassListResponse,
  AdminClassItem,
} from "../types/admin.types";

export async function fetchAdminSpecialties() {
  return await fetchApi<Array<{ id: string; code: string; name: string; major_specialty?: string }>>("/api/v1/specialties");
}

export async function fetchAdminKnowledgeTopics(limit = 100, offset = 0) {
  return await fetchApi<{ items: Array<{ id: string; code: string; name: string; specialty_code: string; description?: string; status: import("../types/admin.types").ContentStatus }>; total: number }>(
    `/api/v1/training/knowledge-topics?limit=${limit}&offset=${offset}`
  );
}

export async function fetchAdminQuestions(limit: number = 50, offset: number = 0, status?: import("../types/admin.types").ContentStatus): Promise<AdminQuestionListResponse> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const query = status ? `&status=${status}` : "";
  return await fetchApi<AdminQuestionListResponse>(`/api/v1/admin/theory/questions?limit=${safeLimit}&offset=${offset}${query}`);
}

export async function createAdminQuestion(payload: {
  difficulty?: QuestionDifficulty;
  topic_competencies: TopicCompetencyKey[];
  irt?: QuestionIRT | null;
  code: string;
  content: {
    type: "MCQ" | "SA";
    stem: string;
    image_url?: string | null;
    mcq_content?: {
      options: Array<{ key: string; text: string }>;
      correct_key: string;
    } | null;
    sa_content?: {
      reference_answer?: string | null;
      answer_points?: Array<{
        description: string;
        accepted_answer: string[];
        weight: number;
      }>;
    } | null;
    options?: Array<{ key: string; text: string }>;
    correct_key?: string;
    rubric_guide?: string;
    reference_answer?: string;
    answer_points?: Array<{
      description: string;
      accepted_answer: string[];
      weight: number;
    }>;
  };

}): Promise<AdminQuestionItem> {
  const contentPayload: Record<string, unknown> = {
    type: payload.content.type,
    stem: payload.content.stem,
    image_url: payload.content.image_url,
  };

  if (payload.content.type === "MCQ") {
    const opts = payload.content.mcq_content?.options || payload.content.options || [];
    const key = payload.content.mcq_content?.correct_key || payload.content.correct_key || "A";
    contentPayload.mcq_content = {
      options: opts,
      correct_key: key,
    };
  } else {
    const ref = payload.content.sa_content?.reference_answer ?? payload.content.reference_answer ?? null;
    const pts = payload.content.sa_content?.answer_points ?? payload.content.answer_points ?? [];
    contentPayload.sa_content = {
      reference_answer: ref,
      answer_points: pts,
    };
  }

  return await fetchApi<AdminQuestionItem>("/api/v1/admin/theory/questions", {
    method: "POST",
    body: JSON.stringify({
      code: payload.code,
      difficulty: payload.difficulty ?? "MEDIUM",
      topic_competencies: payload.topic_competencies,
      irt: payload.irt,
      content: contentPayload,
    }),
  });
}

export async function updateAdminQuestion(
  questionId: string,
  payload: {
    difficulty: QuestionDifficulty;
    topic_competencies: TopicCompetencyKey[];
    irt?: QuestionIRT | null;
    code: string;
    expected_version: number;
    content: {
      type: "MCQ" | "SA";
      stem: string;
    image_url?: string | null;
      mcq_content?: {
        options: Array<{ key: string; text: string }>;
        correct_key: string;
      } | null;
      sa_content?: {
        reference_answer?: string | null;
        answer_points?: Array<{
          description: string;
          accepted_answer: string[];
          weight: number;
        }>;
      } | null;
      options?: Array<{ key: string; text: string }>;
      correct_key?: string;
      rubric_guide?: string;
      reference_answer?: string;
      answer_points?: Array<{
        description: string;
        accepted_answer: string[];
        weight: number;
      }>;
    };

  }
): Promise<AdminQuestionItem> {
  const contentPayload: Record<string, unknown> = {
    type: payload.content.type,
    stem: payload.content.stem,
    image_url: payload.content.image_url,
  };

  if (payload.content.type === "MCQ") {
    const opts = payload.content.mcq_content?.options || payload.content.options || [];
    const key = payload.content.mcq_content?.correct_key || payload.content.correct_key || "A";
    contentPayload.mcq_content = {
      options: opts,
      correct_key: key,
    };
  } else {
    const ref = payload.content.sa_content?.reference_answer ?? payload.content.reference_answer ?? null;
    const pts = payload.content.sa_content?.answer_points ?? payload.content.answer_points ?? [];
    contentPayload.sa_content = {
      reference_answer: ref,
      answer_points: pts,
    };
  }

  return await fetchApi<AdminQuestionItem>(`/api/v1/admin/theory/questions/${questionId}`, {
    method: "PUT",
    body: JSON.stringify({
      code: payload.code,
      expected_version: payload.expected_version,
      difficulty: payload.difficulty,
      topic_competencies: payload.topic_competencies,
      irt: payload.irt,
      content: contentPayload,
    }),
  });
}

export async function deleteAdminQuestion(questionId: string, expectedVersion: number = 1): Promise<void> {
  await fetchApi<void>(`/api/v1/admin/theory/questions/${questionId}?expected_version=${expectedVersion}`, {
    method: "DELETE",
  });
}

export async function updateAdminQuestionStatus(questionId: string, status: import("../types/admin.types").ContentStatus): Promise<AdminQuestionItem> {
  return await fetchApi<AdminQuestionItem>(`/api/v1/admin/theory/questions/${questionId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function copyAdminQuestionVersion(questionId: string, newCode?: string): Promise<AdminQuestionItem> {
  return await fetchApi<AdminQuestionItem>(`/api/v1/admin/theory/questions/${questionId}/copy-version`, {
    method: "POST",
    body: JSON.stringify({ code: newCode }),
  });
}

export async function fetchAdminTests(limit: number = 50, offset: number = 0, isActive: boolean = true): Promise<AdminTestListResponse> {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const query = isActive ? `&is_active=true` : "";
  return await fetchApi<AdminTestListResponse>(`/api/v1/admin/theory/tests?limit=${safeLimit}&offset=${offset}${query}`);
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

export async function updateAdminTest(
  testId: string,
  payload: {
    code: string;
    expected_version: number;
    title: string;
    topic_code: string;
    topic_name: string;
    questions: Array<{ question_id: string; max_score: number }>;
    time_limit_seconds?: number;
    is_active?: boolean;
  }
): Promise<AdminTestItem> {
  return await fetchApi<AdminTestItem>(`/api/v1/admin/theory/tests/${testId}`, {
    method: "PUT",
    body: JSON.stringify({
      code: payload.code,
      expected_version: payload.expected_version,
      title: payload.title,
      topic_code: payload.topic_code,
      topic_name: payload.topic_name,
      questions: payload.questions,
      time_limit_seconds: payload.time_limit_seconds,
      is_active: payload.is_active ?? true,
    }),
  });
}

export async function deleteAdminTest(testId: string, expectedVersion: number = 1): Promise<void> {
  await fetchApi<void>(`/api/v1/admin/theory/tests/${testId}?expected_version=${expectedVersion}`, {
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
  return await fetchApi<AdminUserItem[]>("/api/v1/users");
}

export async function updateAdminUser(userId: string, payload: Partial<AdminUserItem>): Promise<AdminUserItem> {
  return await fetchApi<AdminUserItem>(`/api/v1/users/${userId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function fetchCaseMiniCexConfigs(limit = 50, offset = 0, q = "") {
  return await fetchApi<{ items: import("../types/admin.types").CaseMiniCEXConfigItem[]; total: number }>(
    `/api/v1/clinical/case-minicex-configs?limit=${limit}&offset=${offset}&q=${encodeURIComponent(q)}`
  );
}

export async function fetchMedicalRecords(limit = 50, offset = 0, q = "") {
  return await fetchApi<import("../types/admin.types").CaseConfigListResponse<import("../types/admin.types").MedicalRecordSummary>>(
    `/api/v1/clinical/medical-records?limit=${limit}&offset=${offset}&q=${encodeURIComponent(q)}`
  );
}

export async function fetchMedicalRecord(id: string) {
  return await fetchApi<import("../types/admin.types").MedicalRecordItem>(`/api/v1/clinical/medical-records/${id}`);
}

export async function createMedicalRecord(payload: import("../types/admin.types").MedicalRecordPayload) {
  return await fetchApi<import("../types/admin.types").MedicalRecordItem>("/api/v1/clinical/medical-records/", { method: "POST", body: JSON.stringify(payload) });
}

export async function updateMedicalRecord(id: string, payload: import("../types/admin.types").MedicalRecordContent) {
  return await fetchApi<import("../types/admin.types").MedicalRecordItem>(`/api/v1/clinical/medical-records/${id}`, { method: "PUT", body: JSON.stringify(payload) });
}

export async function deleteMedicalRecord(id: string) {
  return await fetchApi<void>(`/api/v1/clinical/medical-records/${id}`, { method: "DELETE" });
}

export async function createCaseMiniCexConfig(payload: import("../types/admin.types").CaseConfigPayload) {
  return await fetchApi<import("../types/admin.types").CaseMiniCEXConfigItem>("/api/v1/clinical/case-minicex-configs/", { method: "POST", body: JSON.stringify(payload) });
}

export async function createCaseCbdConfig(payload: import("../types/admin.types").CBDConfigPayload) {
  return await fetchApi<import("../types/admin.types").CaseCBDConfigItem>("/api/v1/clinical/case-cbd-configs/", { method: "POST", body: JSON.stringify(payload) });
}

export async function updateCaseMiniCexConfig(id: string, payload: Omit<import("../types/admin.types").CaseConfigPayload, "code" | "version">) {
  return await fetchApi<import("../types/admin.types").CaseMiniCEXConfigItem>(
    `/api/v1/clinical/case-minicex-configs/${id}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

export async function setCaseMiniCexConfigStatus(id: string, status: import("../types/admin.types").ClinicalCaseConfigStatus) {
  return await fetchApi<import("../types/admin.types").CaseMiniCEXConfigItem>(
    `/api/v1/clinical/case-minicex-configs/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }
  );
}

export async function copyCaseMiniCexConfigVersion(id: string) {
  return await fetchApi<import("../types/admin.types").CaseMiniCEXConfigItem>(
    `/api/v1/clinical/case-minicex-configs/${id}/copy-version`,
    { method: "POST" }
  );
}

export async function deleteCaseMiniCexConfig(id: string) {
  return await fetchApi<void>(
    `/api/v1/clinical/case-minicex-configs/${id}`,
    { method: "DELETE" }
  );
}

export async function fetchCaseCbdConfigs(limit = 50, offset = 0, q = "") {
  return await fetchApi<{ items: import("../types/admin.types").CaseCBDConfigItem[]; total: number }>(
    `/api/v1/clinical/case-cbd-configs?limit=${limit}&offset=${offset}&q=${encodeURIComponent(q)}`
  );
}

export async function updateCaseCbdConfig(id: string, payload: Omit<import("../types/admin.types").CBDConfigPayload, "code" | "version">) {
  return await fetchApi<import("../types/admin.types").CaseCBDConfigItem>(
    `/api/v1/clinical/case-cbd-configs/${id}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

export async function setCaseCbdConfigStatus(id: string, status: import("../types/admin.types").ClinicalCaseConfigStatus) {
  return await fetchApi<import("../types/admin.types").CaseCBDConfigItem>(
    `/api/v1/clinical/case-cbd-configs/${id}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }
  );
}

export async function copyCaseCbdConfigVersion(id: string) {
  return await fetchApi<import("../types/admin.types").CaseCBDConfigItem>(
    `/api/v1/clinical/case-cbd-configs/${id}/copy-version`,
    { method: "POST" }
  );
}

export async function deleteCaseCbdConfig(id: string) {
  return await fetchApi<void>(
    `/api/v1/clinical/case-cbd-configs/${id}`,
    { method: "DELETE" }
  );
}

export async function fetchAdminClassRoster(classId: string, offset = 0) {
  return await fetchApi<{ members: Array<{ user_id: string }>; total: number }>(
    `/api/v1/classes/${classId}/roster?limit=100&offset=${offset}`
  );
}

export async function addClassMember(classId: string, userId: string, classRole: "TEACHER" | "RESIDENT" | "STUDENT" = "RESIDENT") {
  return await fetchApi(
    `/api/v1/classes/${classId}/members`,
    {
      method: "POST",
      body: JSON.stringify({ user_id: userId, class_role: classRole }),
    }
  );
}

export async function removeClassMember(classId: string, userId: string) {
  return await fetchApi(
    `/api/v1/classes/${classId}/members/${userId}`,
    {
      method: "DELETE",
    }
  );
}

export async function fetchClassLearningPaths(classId: string) {
  return await fetchApi<import("../types/admin.types").ClassPathAggregateResponse>(
    `/api/v1/learning-paths/class/${classId}`
  );
}

// Options for applying competencies; management lists use training.api.ts.
export async function fetchCompetencyFrameworks(limit: number = 50, offset: number = 0) {
  return await fetchApi<{ items: import("../types/admin.types").CompetencyFrameworkSummary[]; total: number }>(
    `/api/v1/training/competency-frameworks?limit=${limit}&offset=${offset}&status=PUBLISHED`
  );
}

export async function fetchTrainingTree(frameworkId: string) {
  return await fetchApi<import("../types/admin.types").TrainingTreeNode>(
    `/api/v1/admin/training-tree/frameworks/${frameworkId}/tree`
  );
}

export async function updateIRTConfig(
  kind: "framework" | "domain" | "competency" | "topic",
  documentId: string,
  payload: import("../types/admin.types").UpdateIRTConfigRequest
) {
  return await fetchApi(
    `/api/v1/admin/training-tree/${kind}/${documentId}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    }
  );
}

export async function updateContentStatus(
  kind: "framework" | "topic",
  documentId: string,
  status: import("../types/admin.types").ContentStatus
) {
  return await fetchApi(
    `/api/v1/admin/training-tree/${kind}/${documentId}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }
  );
}

export async function copyTrainingTreeVersion(
  kind: "framework" | "topic",
  documentId: string,
  payload: { code?: string; version?: number } = {}
) {
  return await fetchApi(
    `/api/v1/admin/training-tree/${kind}/${documentId}/copy-version`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteTrainingContent(kind: "framework" | "topic", documentId: string) {
  const resource = kind === "framework" ? "competency-frameworks" : "knowledge-topics";
  return fetchApi<void>(`/api/v1/training/${resource}/${documentId}`, { method: "DELETE" });
}

export interface AdminWebSetting {
  name: string;
  config: Record<string, any>;
  schema?: Record<string, any>;
  updated_at?: string;
  updated_by?: string;
}

export async function fetchAdminWebSettings(): Promise<AdminWebSetting[]> {
  return await fetchApi<AdminWebSetting[]>("/api/v1/admin/webcfg/settings");
}

export async function upsertAdminWebSetting(payload: {
  name: string;
  config: Record<string, any>;
  schema?: Record<string, any>;
}): Promise<AdminWebSetting> {
  return await fetchApi<AdminWebSetting>("/api/v1/admin/webcfg/settings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteAdminWebSetting(name: string): Promise<void> {
  return await fetchApi<void>(`/api/v1/admin/webcfg/settings/${name}`, {
    method: "DELETE",
  });
}

export interface LLMTestConnectionPayload {
  provider: string;
  model_name: string;
  api_key: string;
  base_url: string;
  timeout_seconds?: number;
}

export interface LLMTestConnectionResult {
  success: boolean;
  latency_ms: number;
  message: string;
  response_sample?: string;
}

export async function testAdminLLMConnection(
  payload: LLMTestConnectionPayload
): Promise<LLMTestConnectionResult> {
  return await fetchApi<LLMTestConnectionResult>("/api/v1/admin/webcfg/test-llm-connection", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
