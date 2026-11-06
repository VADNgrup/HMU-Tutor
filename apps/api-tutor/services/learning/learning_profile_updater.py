from datetime import datetime, timezone
from math import ceil
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError
from core.config import settings
from models.user import User
from models.tutor.learning_profile import (
    CompetencyProgress, CompetencyTopicProgress, EvidenceRef, EvidenceSummary,
    LearningEvidence, LearningProfile,
)
from services.training.topic_graph_service import TopicGraph, TopicGraphService


def utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def competency_key(ref):
    return ref.framework_id, ref.framework_version, ref.competency_code


def current_observations(evidence: list[LearningEvidence]):
    ordered = sorted(evidence, key=lambda event: (utc(event.occurred_at), str(event.src_id)))
    questions, cases = {}, {}
    for event in ordered:
        if event.src_type == "theory_test":
            for question_id in event.question_ids:
                questions[question_id] = event.src_id
        else:
            cases[(event.medical_record_id, event.rubric_id)] = event.src_id
    return [(event, item) for event in ordered for item in event.observations
            if (questions.get(item.question_id) == event.src_id if event.src_type == "theory_test"
                else cases[(event.medical_record_id, event.rubric_id)] == event.src_id)]


def evidence_refs(observations):
    return [EvidenceRef(src_type=kind, src_id=identifier)
            for kind, identifier in dict.fromkeys((event.src_type, event.src_id) for event, _ in observations)]


def summarize(observations):
    sources = []
    for kind in ("clinical_assessment", "theory_test"):
        values = [(event, item) for event, item in observations if event.src_type == kind]
        if not values and kind == "theory_test":
            sources.append(EvidenceSummary(
                src_type=kind, observation_count=0, question_count=0, answered_question_count=0,
                required_question_count=settings.THEORY_MIN_TOPIC_QUESTIONS, status="insufficient_data",
            ))
        if values:
            scored = [(event, item) for event, item in values if item.score is not None]
            leveled = [(event, item) for event, item in values if item.level is not None]
            score = sum(item.score * item.weight for _, item in scored) / sum(item.weight for _, item in scored) if scored else None
            average = sum(item.level * item.weight for _, item in leveled) / sum(item.weight for _, item in leveled) if leveled else None
            level = None if average is None else ceil(average - 0.5)
            theory = {}
            if kind == "theory_test":
                answered = len({item.question_id for _, item in values if item.answered is True})
                required = settings.THEORY_MIN_TOPIC_QUESTIONS
                theory = {
                    "question_count": len({item.question_id for _, item in values}),
                    "answered_question_count": answered,
                    "required_question_count": required,
                    "status": ("insufficient_data" if answered < required else "needs_practice" if score < 0.6
                               else "average" if score < 0.8 else "good"),
                }
            sources.append(EvidenceSummary(
                src_type=kind,
                score=round(score, 6) if score is not None else None, level=level, **theory,
                observation_count=len(values), evidence_refs=evidence_refs(values),
                last_practiced_at=max(utc(event.occurred_at) for event, _ in values),
            ))
    return sources


class LearningProfileUpdater:
    def calculate_competency_progress(self, profile: LearningProfile, evidence: list[LearningEvidence], graph: TopicGraph):
        groups = {}
        for topic in graph.topics.values():
            if topic.is_active and (not profile.specialty_code or topic.specialty_code == profile.specialty_code):
                for ref in topic.competency_refs:
                    groups.setdefault(competency_key(ref), {})[topic.code] = []
        observed = {}
        for event, item in current_observations(evidence):
            key = competency_key(item)
            topics = groups.setdefault(key, {})
            observed.setdefault(key, []).append((event, item))
            for code in item.topic_codes:
                topics.setdefault(code, []).append((event, item))
        progress = []
        order = {code: index for index, code in enumerate(graph.topological_order)}
        for key, topics in sorted(groups.items(), key=lambda pair: tuple(map(str, pair[0]))):
            values = observed.get(key, [])
            topic_progress = [CompetencyTopicProgress(
                topic_code=code, sources=summarize(topics[code]),
                prerequisite_topic_codes=sorted(graph.prerequisites.get(code, [])),
                similar_topic_codes=sorted(graph.similars.get(code, [])),
            ) for code in sorted(topics, key=lambda code: (order.get(code, len(order)), code))]
            sources = summarize(values)
            progress.append(CompetencyProgress(
                framework_id=key[0], framework_version=key[1], competency_code=key[2],
                sources=sources, topic_progress=topic_progress,
                level=next((source.level for source in sources if source.level is not None), None),
                weak_topic_codes=[topic.topic_code for topic in topic_progress
                                  if any(source.status == "needs_practice" if source.src_type == "theory_test"
                                         else (source.level is not None and source.level < 3) or (source.score is not None and source.score < 0.6) for source in topic.sources)],
                evidence_refs=evidence_refs(values),
                unmapped_evidence_refs=evidence_refs([(event, item) for event, item in values if not item.topic_codes]),
            ))
        return progress

    async def apply(self, user_id, event: LearningEvidence) -> LearningProfile:
        graph = await TopicGraphService().load()
        for code in event.topic_codes:
            if code not in graph.topics:
                raise HTTPException(status_code=422, detail=f"Unknown evidence topic: {code}")
        for item in event.observations:
            for code in item.topic_codes:
                refs = graph.topics[code].competency_refs
                if refs and competency_key(item) not in {competency_key(ref) for ref in refs}:
                    raise HTTPException(status_code=422, detail=f"Competency is not linked to topic: {code}")
        for _ in range(8):
            profile = await LearningProfile.find_one({"user_id": user_id})
            if profile is None:
                user = await User.get(user_id)
                if user is None:
                    raise HTTPException(status_code=404, detail="Learner not found")
                try:
                    await LearningProfile(user_id=user_id, specialty_code=user.specialty_code).insert()
                except DuplicateKeyError:
                    pass
                continue
            existing = next((item for item in profile.evidence
                             if item.src_id == event.src_id and item.src_type == event.src_type), None)
            if existing is not None and existing.source_version > event.source_version:
                return profile
            if existing == event:
                return profile
            evidence = sorted([item for item in profile.evidence
                               if (item.src_type, item.src_id) != (event.src_type, event.src_id)] + [event],
                              key=lambda item: (utc(item.occurred_at), item.src_type, str(item.src_id)))
            values = {
                "evidence": [item.model_dump() for item in evidence],
                "competency_progress": [item.model_dump() for item in self.calculate_competency_progress(profile, evidence, graph)],
                "graph_version": graph.graph_version, "updated_at": datetime.now(timezone.utc),
                "clinical_assessment_attempts": list(dict.fromkeys([
                    *profile.clinical_assessment_attempts,
                    *[item.src_id for item in evidence if item.src_type == "clinical_assessment"],
                ])),
                "theory_test_attempts": list(dict.fromkeys([
                    *profile.theory_test_attempts,
                    *[item.src_id for item in evidence if item.src_type == "theory_test"],
                ])),
            }
            guard = ({"$or": [{"progress_version": 0}, {"progress_version": {"$exists": False}}]}
                     if profile.progress_version == 0 else {"progress_version": profile.progress_version})
            result = await LearningProfile.get_motor_collection().update_one(
                {"_id": profile.id, **guard}, {"$set": values, "$inc": {"progress_version": 1}},
            )
            if result.modified_count:
                return await LearningProfile.get(profile.id)
        raise HTTPException(status_code=409, detail="Learning profile changed; retry evidence update")

    async def refresh(self, user_id, graph: TopicGraph | None = None) -> LearningProfile | None:
        graph = graph or await TopicGraphService().load()
        for _ in range(8):
            profile = await LearningProfile.find_one({"user_id": user_id})
            if profile is None:
                return None
            progress = self.calculate_competency_progress(profile, profile.evidence, graph)
            if profile.graph_version == graph.graph_version and profile.competency_progress == progress:
                return profile
            guard = ({"$or": [{"progress_version": 0}, {"progress_version": {"$exists": False}}]}
                     if profile.progress_version == 0 else {"progress_version": profile.progress_version})
            changed = await LearningProfile.get_motor_collection().update_one(
                {"_id": profile.id, **guard},
                {"$set": {"competency_progress": [item.model_dump() for item in progress],
                          "graph_version": graph.graph_version, "updated_at": datetime.now(timezone.utc)},
                 "$inc": {"progress_version": 1}},
            )
            if changed.modified_count:
                return await LearningProfile.get(profile.id)
        raise HTTPException(status_code=409, detail="Learning profile changed; retry refresh")
