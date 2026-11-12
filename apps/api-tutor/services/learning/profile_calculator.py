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
    return ref.framework_id, ref.framework_version, ref.competency_code


def calculate_framework_progress(profile, evidence, graph, frameworks):
    unique = {(item.assessment_id, item.evidence_code): item for item in evidence}
    groups = defaultdict(lambda: defaultdict(list))
    for topic in graph.topics.values():
        if topic.is_active and (not profile.specialty_code or topic.specialty_code == profile.specialty_code):
            for ref in topic.competency_refs:
                groups[competency_key(ref)][topic.code]
    for item in unique.values():
        for ref in item.competency_refs:
            for code in item.topic_codes:
                groups[competency_key(ref)][code].append(item)

    order = {code: i for i, code in enumerate(graph.topological_order)}
    progress = []
    for framework in frameworks:
        policy = framework.irt
        domains = []
        for domain in framework.domain_competencies:
            output = DomainCompetencyProgress(domain_code=domain.code)
            root = Node(domain.irt, output)
            for competency in domain.competencies:
                key = framework.id, framework.version, competency.code
                competency_output = CompetencyProgress(competency_code=competency.code)
                parent = Node(competency.irt, competency_output)
                for code, values in sorted(groups[key].items(), key=lambda pair: (order.get(pair[0], len(order)), pair[0])):
                    topic = graph.topics.get(code)
                    topic_output = CompetencyTopicProgress(topic_code=code, evidence=values)
                    competency_output.topic_progress.append(topic_output)
                    if not topic or not topic.is_active:
                        continue
                    refs = [r for r in topic.competency_refs
                            if r.framework_id == framework.id and r.framework_version == framework.version]
                    primary = getattr(topic, "measurement_competency_ref", None)
                    if primary is None and len(refs) == 1:
                        primary = refs[0]
                    if primary is None or competency_key(primary) != key or not policy:
                        continue
                    eligible = [e for e in values if e.irt
                                and e.irt.model_version == policy.model_version
                                and e.irt.measurement_topic_code == code
                                and log_likelihood(e.irt, e.result, np.array([0.0])) is not None]
                    selected = sorted(eligible, key=lambda e: (utc(e.assessed_at), str(e.assessment_id), e.evidence_code),
                                      reverse=True)[:policy.k]
                    parent.children.append(Node(topic.irt, topic_output, selected))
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
