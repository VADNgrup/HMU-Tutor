import type { CompetencyType, QuestionCompetencyRef, TrainingTreeNode } from "../types/admin.types";

export interface TopicCompetencyPair { topic_code: string; competency_ref: QuestionCompetencyRef }
export interface TopicCompetencyOption extends TopicCompetencyPair {
  competencyType: CompetencyType; topicName: string; specialty_code: string; competencyName: string; frameworkName: string; domainName: string; hasIRT: boolean;
}
export const competencyRefKey = (ref: QuestionCompetencyRef) => JSON.stringify([ref.framework_id, ref.framework_version, ref.competency_code]);
export const topicCompetencyKey = (pair: TopicCompetencyPair) => JSON.stringify([pair.topic_code, competencyRefKey(pair.competency_ref)]);

export function topicCompetencyOptions(trees: TrainingTreeNode[], topics: { code: string; name: string; specialty_code: string }[]): TopicCompetencyOption[] {
  const metadata = new Map(topics.map(topic => [topic.code, topic]));
  const options = trees.flatMap(tree => (tree.children || []).flatMap(domain => (domain.children || []).flatMap(competency =>
    (competency.children || []).filter(node => node.kind === "topic" && metadata.has(node.code)).map(node => ({
      topic_code: node.code, competency_ref: { framework_id: tree.document_id, framework_version: tree.version || 1, competency_code: competency.code },
      topicName: metadata.get(node.code)!.name, specialty_code: metadata.get(node.code)!.specialty_code,
      competencyType: competency.competency_type ?? "SKILL", competencyName: competency.name, frameworkName: tree.name, domainName: domain.name, hasIRT: !!node.irt,
    }))
  )));
  return [...new Map(options.map(option => [topicCompetencyKey(option), option])).values()];
}

export function inferTopicCompetencyPairs(topicCodes: string[], refs: QuestionCompetencyRef[], options: TopicCompetencyOption[]): TopicCompetencyPair[] {
  const topics = new Set(topicCodes);
  const keys = new Set(refs.map(competencyRefKey));
  return options.filter(option => topics.has(option.topic_code) && keys.has(competencyRefKey(option.competency_ref)));
}

export function topicCompetencyPayload(pairs: TopicCompetencyPair[]) {
  return {
    topic_codes: [...new Set(pairs.map(pair => pair.topic_code))],
    competency_refs: [...new Map(pairs.map(({ competency_ref: ref }) => [competencyRefKey(ref), {
      framework_id: ref.framework_id, framework_version: ref.framework_version, competency_code: ref.competency_code,
    }])).values()],
  };
}
