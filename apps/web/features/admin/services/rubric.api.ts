import { fetchApi } from "@/lib/api-client";

export type AssessmentType = "MINI_CEX" | "CBD" | "DOPS";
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
