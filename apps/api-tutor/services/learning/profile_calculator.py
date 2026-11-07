from collections import defaultdict
from datetime import timezone
from math import ceil, isfinite
from models.tutor.learning_profile import (
    CompetencyProgress, CompetencyTopicProgress, 
    DomainCompetencyProgress, FrameworkProgress,
)

SOURCE_POLICIES = {
    "mcq": (5, (0.5, 0.7, 0.85)),
    "sa": (5, (1.5, 2.5, 3.5)),
    "mini_cex": (5, (1.5, 2.5, 3.5)),
    "cbd": (5, (1.5, 2.5, 3.5)),
    "dops": (5, (1.5, 2.5, 3.5)),
}


def utc(value):
    value = value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
    return value.replace(microsecond=value.microsecond // 1000 * 1000)


def competency_key(ref):
    return ref.framework_id, ref.framework_version, ref.competency_code


def mean_level(levels):
    levels = [level for level in levels if level is not None]
    return ceil(sum(levels) / len(levels) - 0.5) if levels else None


def summarize(evidence):
    groups = defaultdict(list)
    for item in evidence:
        groups[item.source_type].append(item)
    summaries = []
    for kind, items in sorted(groups.items()):
        scored, independent = [], set()
        for item in items:
            result = item.result
            value = result.get("correct") if kind == "mcq" else result.get("level")
            weight = result.get("weight", 1)
            if value is None or not isfinite(value) or not isfinite(weight) or weight <= 0:
                continue
            scored.append((value, weight))
            if result.get("answered", True):
                # Repeats contribute to the mean, but cannot alone satisfy N.
                independent.add(item.evidence_code if kind in ("mcq", "sa") else item.assessment_id)
        policy = SOURCE_POLICIES.get(kind)
        level = None
        if policy and len(independent) >= policy[0] and scored:
            average = sum(value * weight for value, weight in scored) / sum(weight for _, weight in scored)
            level = 1 + sum(average >= threshold for threshold in policy[1])
        summaries.append(level)
    return summaries

def calculate_framework_progress(profile, evidence, graph, frameworks):
    groups, direct = defaultdict(lambda: defaultdict(list)), defaultdict(list)
    for topic in graph.topics.values():
        if topic.is_active and (not profile.specialty_code or topic.specialty_code == profile.specialty_code):
            for ref in topic.competency_refs:
                groups[competency_key(ref)][topic.code]
    for item in evidence:
        for ref in item.competency_refs:
            key = competency_key(ref)
            if not item.topic_codes:
                direct[key].append(item)
            for code in item.topic_codes:
                groups[key][code].append(item)
    order = {code: i for i, code in enumerate(graph.topological_order)}
    progress = []
    for framework in frameworks:
        domains = []
        for domain in framework.domain_competencies:
            competencies = []
            for competency in domain.competencies:
                key = framework.id, framework.version, competency.code
                topics = []
                for code, values in sorted(groups[key].items(), key=lambda pair: (order.get(pair[0], len(order)), pair[0])):
                    sources = summarize(values)
                    topics.append(CompetencyTopicProgress(
                        topic_code=code, evidence=values,
                        level=mean_level(sources),
                    ))
                competencies.append(CompetencyProgress(
                    competency_code=competency.code,
                    topic_progress=topics, direct_evidence=direct[key],
                    level=mean_level(topic.level for topic in topics),
                ))
            domains.append(DomainCompetencyProgress(
                domain_code=domain.code, competencies=competencies, level=mean_level(competency.level for competency in competencies),
            ))
        progress.append(FrameworkProgress(
            framework_id=framework.id, framework_version=framework.version, domain_competencies=domains,
        ))
    return progress
