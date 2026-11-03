from datetime import datetime, timezone
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError
from models.user import User
from models.tutor.learning_profile import EvidenceRef, LearningEvidence, LearningProfile, TopicProgress, CompetencyProgress
from services.training.topic_graph_service import TopicGraph, TopicGraphService

MIN_ASSESSED_ATTEMPTS = 1

def utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value

class LearningProfileUpdater:
    def calculate_topic_progress(self, profile: LearningProfile, evidence: list[LearningEvidence], graph: TopicGraph):
        codes = {code for code, topic in graph.topics.items() if topic.is_active
                 and (not profile.specialty_code or topic.specialty_code == profile.specialty_code)}
        codes.update(item.topic_code for event in evidence for item in event.topics)
        progress = []

        for code in sorted(codes):
            observed = [(event, item) for event in evidence for item in event.topics if item.topic_code == code]
            assessed = [(event, item) for event, item in observed if item.score is not None]
            score = (round(sum(item.score for _, item in assessed) / len(assessed), 6)
                     if len(assessed) >= MIN_ASSESSED_ATTEMPTS else None)
            state = ("unassessed" if score is None else "mastered" if score >= 0.8
                     else "developing" if score >= 0.6 else "needs_practice")
            latest = max(observed, key=lambda pair: (utc(pair[0].occurred_at), str(pair[0].src_id)), default=None)
            progress.append(TopicProgress(
                topic_code=code, state=state, mastery_score=score,
                evidence_refs=[EvidenceRef(src_id=event.src_id, src_type=event.src_type) for event, _ in observed],
                last_practiced_at=utc(latest[0].occurred_at) if latest else None,
            ))
        return progress

    def calculate_competency_progress(self, evidence: list[LearningEvidence]):
        observed = {}
        for event in evidence:
            for item in event.competencies:
                key = (item.framework_id, item.framework_version, item.competency_code)
                observed.setdefault(key, {})[(event.src_type, event.src_id)] = event

        return [CompetencyProgress(
            framework_id=key[0], framework_version=key[1], competency_code=key[2], level=None,
            evidence_refs=[EvidenceRef(src_id=event.src_id, src_type=event.src_type) for event in events.values()],
        ) for key, events in sorted(observed.items(), key=lambda item: tuple(map(str, item[0])))]

    async def apply(self, user_id, event: LearningEvidence) -> LearningProfile:
        graph = await TopicGraphService().load()
        for item in event.topics:
            if item.topic_code not in graph.topics:
                raise HTTPException(status_code=422, detail=f"Unknown evidence topic: {item.topic_code}")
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
            if existing == event:
                return profile
            retained = [item for item in profile.evidence
                        if not (item.src_id == event.src_id and item.src_type == event.src_type)]
            evidence = sorted([*retained, event], key=lambda item: (utc(item.occurred_at), item.src_type, str(item.src_id)))
            values = {
                "evidence": [item.model_dump() for item in evidence],
                "competency_progress": [item.model_dump() for item in self.calculate_competency_progress(evidence)],
                "topic_progress": [item.model_dump() for item in self.calculate_topic_progress(profile, evidence, graph)],
                "graph_version": graph.graph_version,
                "updated_at": datetime.now(timezone.utc),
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
            if profile is None or profile.graph_version == graph.graph_version:
                return profile
            guard = ({"$or": [{"progress_version": 0}, {"progress_version": {"$exists": False}}]}
                     if profile.progress_version == 0 else {"progress_version": profile.progress_version})
            changed = await LearningProfile.get_motor_collection().update_one(
                {"_id": profile.id, **guard},
                {"$set": {"competency_progress": [item.model_dump() for item in self.calculate_competency_progress(profile.evidence)],
                          "topic_progress": [item.model_dump() for item in self.calculate_topic_progress(profile, profile.evidence, graph)],
                          "graph_version": graph.graph_version,
                          "updated_at": datetime.now(timezone.utc)},
                 "$inc": {"progress_version": 1}},
            )
            if changed.modified_count:
                return await LearningProfile.get(profile.id)
        raise HTTPException(status_code=409, detail="Learning profile changed; retry refresh")
