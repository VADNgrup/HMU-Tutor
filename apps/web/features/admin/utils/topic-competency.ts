import type { CompetencyType, TopicCompetencyKey, TrainingTreeNode } from "../types/admin.types";

export type TopicCompetencyPair = TopicCompetencyKey;
export interface TopicCompetencyOption extends TopicCompetencyPair {
  competencyType: CompetencyType; topicName: string; specialty_code: string; competencyName: string; frameworkName: string; domainName: string; hasIRT: boolean;
}
export const topicCompetencyKey = (pair: TopicCompetencyPair) => JSON.stringify([pair.topic_code, pair.competency_code]);

export function topicCompetencyOptions(trees: TrainingTreeNode[], topics: { code: string; name: string; specialty_code: string }[]): TopicCompetencyOption[] {
  const metadata = new Map(topics.map(topic => [topic.code, topic]));
  const options = trees.flatMap(tree => (tree.children || []).flatMap(domain => (domain.children || []).filter(c => c.competency_type === "KNOWLEDGE").flatMap(competency =>
    (competency.children || []).filter(node => node.kind === "topic" && metadata.has(node.code)).map(node => ({
      topic_code: node.code, competency_code: competency.code,
      topicName: metadata.get(node.code)!.name, specialty_code: metadata.get(node.code)!.specialty_code,
      competencyType: competency.competency_type ?? "SKILL", competencyName: competency.name, frameworkName: tree.name, domainName: domain.name, hasIRT: !!node.irt,
    }))
  )));
  return [...new Map(options.map(option => [topicCompetencyKey(option), option])).values()];
}

export function topicCompetencyPayload(pairs: TopicCompetencyPair[]) {
  return { topic_competencies: pairs.map(({ topic_code, competency_code }) => ({ topic_code, competency_code })) };
}
