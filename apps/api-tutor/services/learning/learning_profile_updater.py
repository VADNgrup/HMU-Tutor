from datetime import datetime, timezone
from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError
from bson import BSON
from models.user import User
from models.tutor.learning_profile import LearningProfile, LearningPathStep
from beanie import PydanticObjectId
from beanie.odm.utils.encoder import Encoder
from models.training.competency_framework import TrainingCompetencyFramework
from services.training.topic_graph_service import TopicGraphService
from services.learning.evidence_parameters import attach_parameters
from services.learning.profile_calculator import calculate_framework_progress, competency_key, utc

def read_evidence(profile: LearningProfile):
    evidence = {}
    for framework in profile.framework_progress:
        for domain in framework.domain_competencies:
            for competency in domain.competencies:
                items = [item for topic in competency.topic_progress for item in topic.evidence]
                for item in items:
                    item.assessed_at = utc(item.assessed_at)
                    evidence[(item.assessment_id, item.evidence_code)] = item
    return list(evidence.values())

def _same_progress(stored, progress):
    return BSON.encode({"progress": stored}) == BSON.encode({"progress": Encoder().encode(progress)})


class LearningProfileUpdater:
    async def frameworks(self, profile, evidence):
        ids = list({ref.framework_id for item in evidence for ref in item.competency_refs})
        active = {"status": "PUBLISHED"}
        if profile.specialty_code:
            active["major_specialty"] = profile.specialty_code
        return await TrainingCompetencyFramework.find(
            {"$or": [active, {"_id": {"$in": ids}}]}
        ).sort([("code", 1), ("version", 1)]).to_list()

    async def update(self, user_id, batch=None, graph=None):
        from services.learning.path_service import generate_learning_path

        graph = graph or await TopicGraphService().load()
        collection = LearningProfile.get_motor_collection()
        for _ in range(8):
            raw = await collection.find_one({"user_id": user_id})
            if raw is None:
                if batch is None:
                    return None
                user = await User.get(user_id)
                if user is None:
                    raise HTTPException(status_code=404, detail="Learner not found")
                try:
                    await LearningProfile(user_id=user_id, specialty_code=user.specialty_code).insert()
                except DuplicateKeyError:
                    pass
                continue

            profile = LearningProfile.model_validate(raw)
            evidence = read_evidence(profile)
            if batch is not None:
                existing = [item for item in evidence if item.assessment_id == batch.assessment_id]
                version = profile.assessment_versions.get(str(batch.assessment_id), 0)
                if version <= batch.source_version:
                    profile.assessment_versions[str(batch.assessment_id)] = batch.source_version
                    previous = {item.evidence_code: item.assessed_at for item in existing}
                    for item in batch.evidence:
                        item.source_version = batch.source_version
                        item.assessed_at = utc(previous.get(item.evidence_code, item.assessed_at))
                    evidence = [item for item in evidence if item.assessment_id != batch.assessment_id] + batch.evidence
            evidence = sorted(evidence, key=lambda item: (utc(item.assessed_at), item.evidence_code))

            frameworks = await self.frameworks(profile, evidence)
            if batch is not None:
                known = {(f.id, f.version, c.code) for f in frameworks for d in f.domain_competencies for c in d.competencies}
                for item in batch.evidence:
                    if any(competency_key(ref) not in known for ref in item.competency_refs):
                        raise HTTPException(status_code=422, detail="Unknown evidence competency or framework version")
                    for code in item.topic_codes:
                        topic = graph.topics.get(code)
                        if topic is None:
                            raise HTTPException(status_code=422, detail=f"Unknown evidence topic: {code}")
                        allowed = {competency_key(ref) for ref in topic.competency_refs}
                        if allowed and item.competency_refs and not any(competency_key(ref) in allowed for ref in item.competency_refs):
                            raise HTTPException(status_code=422, detail=f"Competency is not linked to topic: {code}")
                        
            # Recompute p(Theta | E_K) from the hierarchy prior and the new window,
            # never use the previous posterior as a prior for overlapping evidence.
            await attach_parameters(evidence)
            progress = calculate_framework_progress(profile, evidence, graph, frameworks)
            profile.framework_progress = progress
            paths = await generate_learning_path(profile, graph)
            same_path = [step.content for step in profile.path_steps] == paths
            if (_same_progress(raw.get("framework_progress", []), progress) and same_path
                    and raw.get("assessment_versions", {}) == profile.assessment_versions):
                return profile
            if not same_path:
                profile.path_steps = [LearningPathStep(
                    id=PydanticObjectId(), step_order=index, content=path,
                ) for index, path in enumerate(paths, start=1)]
            
            guard = {key: raw[key] if key in raw else {"$exists": False}
                     for key in ("framework_progress", "specialty_code", "path_steps", "assessment_versions")}
            result = await collection.update_one(
                {"_id": profile.id, **guard},
                {"$set": {"framework_progress": Encoder().encode(progress),
                          "assessment_versions": profile.assessment_versions,
                          "path_steps": [step.model_dump() for step in profile.path_steps],
                          "updated_at": datetime.now(timezone.utc)}},
            )
            if result.matched_count:
                return await LearningProfile.get(profile.id)
        raise HTTPException(status_code=409, detail="Learning profile changed; retry update")

    async def apply(self, user_id, batch):
        return await self.update(user_id, batch=batch)

    async def refresh(self, user_id, graph=None):
        return await self.update(user_id, graph=graph)
