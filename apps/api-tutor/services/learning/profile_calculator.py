from collections import defaultdict
from datetime import timezone
import numpy as np
from models.tutor.learning_profile import (
    CompetencyProgress, CompetencyTopicProgress, DomainCompetencyProgress, FrameworkProgress,
)
from services.learning.irt_inference import Node, infer, log_likelihood


def utc(value):
    value = value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
    return value.replace(microsecond=value.microsecond // 1000 * 1000)


def competency_key(ref):
    return ref if isinstance(ref, str) else ref.key.competency_code


def select_evidence(values, policy):
    eligible = [e for e in values if e.irt and e.irt.model_version == policy.model_version
                and log_likelihood(e.irt, e.result, np.array([0.0])) is not None]
    return sorted(eligible, key=lambda e: (utc(e.assessed_at), str(e.assessment_id), e.evidence_code),
                  reverse=True)[:policy.k]


def calculate_framework_progress(profile, evidence, graph, frameworks):
    unique = {(item.assessment_id, item.evidence_code): item for item in evidence}
    groups = defaultdict(lambda: defaultdict(list))
    direct = defaultdict(list)
    for topic in graph.topics.values():
        if topic.status == "PUBLISHED" and (not profile.specialty_code or topic.specialty_code == profile.specialty_code):
            for ref in topic.competencies:
                groups[competency_key(ref)][topic.code]
    for item in unique.values():
        for key in {key.competency_code for key in item.topic_competencies}:
            for code in {pair.topic_code for pair in item.topic_competencies if pair.competency_code == key}:
                groups[key][code].append(item)
        for code in set(item.competency_codes):
            direct[code].append(item)

    order = {code: i for i, code in enumerate(graph.topological_order)}
    progress = []
    for framework in frameworks:
        policy = framework.irt
        domains = []
        for domain in framework.domain_competencies:
            output = DomainCompetencyProgress(domain_code=domain.code)
            root = Node(domain.irt, output)
            for competency in domain.competencies:
                key = competency.code
                competency_output = CompetencyProgress(competency_code=competency.code, evidence=direct[key])
                parent = Node(competency.irt, competency_output)
                if policy:
                    parent.evidence = select_evidence(direct[key], policy)
                for code, values in sorted(groups[key].items(), key=lambda pair: (order.get(pair[0], len(order)), pair[0])):
                    topic = graph.topics.get(code)
                    topic_output = CompetencyTopicProgress(topic_code=code, evidence=values)
                    competency_output.topic_progress.append(topic_output)
                    if not topic or topic.status != "PUBLISHED":
                        continue
                    relation = next((ref for ref in topic.competencies if competency_key(ref) == key), None)
                    if relation is None or not policy:
                        continue
                    selected = select_evidence(values, policy)
                    parent.children.append(Node(relation.irt, topic_output, selected))
                root.children.append(parent)
                output.competencies.append(competency_output)
            if policy:
                infer(root, policy)
            domains.append(output)
        progress.append(
            FrameworkProgress(
                framework_id=framework.id, 
                framework_version=framework.version,
                model_version=policy.model_version if policy else None,
                domain_competencies=domains)
            )
    return progress
