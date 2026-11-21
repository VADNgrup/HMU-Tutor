import { fetchApi } from "@/lib/api-client";
import type { CompetencyType, ContentStatus, IRTNodeConfig, IRTPolicyConfig, QuestionCompetencyRef } from "../types/admin.types";

export type TrainingKind = "framework" | "curriculum" | "topic";
export type { CompetencyType } from "../types/admin.types";
export interface TrainingCompetency { code: string; name: string; type: CompetencyType; irt: IRTNodeConfig | null; milestones: { level: string; description: string }[] }
export interface TrainingDomain { code: string; name: string; irt: IRTNodeConfig | null; competencies: TrainingCompetency[] }
export interface FrameworkContent { code: string; name: string; version: number; major_specialty: string; irt: (IRTPolicyConfig & { model_version?: string }) | null; domain_competencies: TrainingDomain[] }
export interface CurriculumContent { code: string; name: string; version: number; specialty_code: string; is_active: boolean; courses: { code: string; name: string; round: number; topic_codes: string[] }[] }
export interface TopicContent {
  code: string; name: string; specialty_code: string; description: string; keywords: string[]; graph_version: number;
  competency_refs: (QuestionCompetencyRef & { irt?: IRTNodeConfig | null })[];
  prerequisites: { topic_code: string; weight: number; rationale: string; status: string }[];
  similars: { topic_code: string; weight: number; rationale: string; status: string }[];
}
export type FrameworkItem = FrameworkContent & { id: string; status: ContentStatus };
export type CurriculumItem = CurriculumContent & { id: string };
export type TopicItem = TopicContent & { id: string; status: ContentStatus };
export type TrainingItem = FrameworkItem | CurriculumItem | TopicItem;
export type TrainingContent = FrameworkContent | CurriculumContent | TopicContent;
const resources = { framework: "competency-frameworks", curriculum: "curriculums", topic: "knowledge-topics" };
const base = (kind: TrainingKind) => `/api/v1/training/${resources[kind]}`;
export function listTrainingItems(kind: TrainingKind, query: URLSearchParams) {
  return fetchApi<{ items: TrainingItem[]; total: number }>(`${base(kind)}?${query}`);
}
export async function allTrainingItems(kind: TrainingKind, filters: Record<string, string> = {}) {
  const items: TrainingItem[] = [];
  let total = 0;
  do {
    const response = await listTrainingItems(kind, new URLSearchParams({ ...filters, limit: "100", offset: String(items.length) }));
    items.push(...response.items); total = response.total;
    if (!response.items.length) break;
  } while (items.length < total);
  return items;
}
export function getTrainingItem(kind: TrainingKind, id: string) { return fetchApi<TrainingItem>(`${base(kind)}/${id}`); }
export function saveTrainingItem(kind: TrainingKind, content: TrainingContent, id?: string) {
  return fetchApi<TrainingItem>(id ? `${base(kind)}/${id}` : `${base(kind)}/`, { method: id ? "PUT" : "POST", body: JSON.stringify(content) });
}
export function deleteTrainingItem(kind: TrainingKind, id: string) { return fetchApi<void>(`${base(kind)}/${id}`, { method: "DELETE" }); }
export function trainingContent(item: TrainingItem): TrainingContent {
  if ("domain_competencies" in item) {
    const { code, name, version, major_specialty, irt, domain_competencies } = item;
    return { code, name, version, major_specialty, irt, domain_competencies };
  }
  if ("courses" in item) {
    const { code, name, version, specialty_code, is_active, courses } = item;
    return { code, name, version, specialty_code, is_active, courses };
  }
  const { code, name, specialty_code, description, keywords, graph_version, competency_refs, prerequisites, similars } = item;
  return { code, name, specialty_code, description, keywords, graph_version, competency_refs, prerequisites, similars };
}
