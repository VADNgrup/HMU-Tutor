import { fetchApi } from "@/lib/api-client";

export type AssessmentType = "MINI_CEX" | "CBD" | "DOPS";
export const assessmentTypeLabels: Record<AssessmentType, string> = {
  MINI_CEX: "Đánh giá lâm sàng ngắn (Mini-CEX)",
  CBD: "Thảo luận ca bệnh (CBD)",
  DOPS: "Quan sát trực tiếp kỹ năng thực hành (DOPS)",
};
export const evidenceTypeLabels = {
  MESSAGE: "Hội thoại", CLINICAL_ACTION: "Thao tác lâm sàng", PHYSICAL_EXAM: "Khám thực thể",
  INVESTIGATION: "Cận lâm sàng", CASE_PRESENTATION: "Trình bày ca bệnh", REASONING_ANSWER: "Trả lời lập luận lâm sàng",
  SELF_ASSESSMENT: "Tự đánh giá", FEEDBACK: "Phản hồi", ACTION_PLAN: "Kế hoạch hành động", REFLECTION: "Tự phản tư",
};
export const evidenceTypes = ["MESSAGE", "CLINICAL_ACTION", "PHYSICAL_EXAM", "INVESTIGATION", "CASE_PRESENTATION", "REASONING_ANSWER", "SELF_ASSESSMENT", "FEEDBACK", "ACTION_PLAN", "REFLECTION"] as const;
export interface RubricCriterion {
  criterion_code: string; name: string; description: string; weight: number;
  is_required: boolean; is_global: boolean; assessable_in_text: boolean; question_addressable: boolean;
  focus_areas: string[];
  evidence_requirements: { requirement_code: string; evidence_type: typeof evidenceTypes[number]; description: string; required: boolean }[];
  levels: { level: number; label: string; descriptor: string }[];
}
export interface RubricContent { name: string; description: string; assessment_type: AssessmentType; criterias: RubricCriterion[] }
export interface RubricSummary { id: string; code: string; version: string; name: string; description: string; assessment_type: AssessmentType; status: "DRAFT" | "PUBLISHED" | "ARCHIVED" }
export type RubricDetail = RubricSummary & RubricContent;
const base = "/api/v1/clinical/assessment-rubrics";
export function listRubrics(query: URLSearchParams) { return fetchApi<{ items: RubricSummary[]; total: number }>(`${base}?${query}`); }
export function getRubric(id: string) { return fetchApi<RubricDetail>(`${base}/${id}`); }
export function saveRubric(content: RubricContent, identity: { code: string; version: string }, id?: string) {
  return fetchApi<RubricDetail>(id ? `${base}/${id}` : `${base}/`, { method: id ? "PUT" : "POST", body: JSON.stringify(id ? content : { ...content, ...identity }) });
}
export function removeRubric(id: string) { return fetchApi<void>(`${base}/${id}`, { method: "DELETE" }); }
export function setRubricStatus(id: string, status: RubricSummary["status"]) {
  return fetchApi<RubricDetail>(`${base}/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
}
export function copyRubricVersion(id: string, version?: string) {
  return fetchApi<RubricDetail>(`${base}/${id}/copy-version`, { method: "POST", body: JSON.stringify({ version }) });
}
