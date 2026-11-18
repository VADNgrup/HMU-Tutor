from dataclasses import dataclass
from hashlib import sha256
from heapq import heappop, heappush
import json
from fastapi import HTTPException
from models.training.knowledge_topic import TrainingKnowledgeTopic

@dataclass
class TopicGraph:
    topics: dict[str, TrainingKnowledgeTopic]
    prerequisites: dict[str, set[str]]
    similars: dict[str, set[str]]
    topological_order: list[str]
    graph_version: str

class TopicGraphService:
    async def load(self) -> TopicGraph:
        return self.build(await TrainingKnowledgeTopic.find_all().to_list())

    def build(self, topics: list[TrainingKnowledgeTopic]) -> TopicGraph:
        by_code = {topic.code: topic for topic in topics}
        errors = []
        if len(by_code) != len(topics):
            errors.append("Duplicate topic codes")
        prerequisites = {code: set() for code in by_code}
        similars = {code: set() for code in by_code}
        for topic in topics:
            for field, target in (("prerequisites", prerequisites), ("similars", similars)):
                relations = getattr(topic, field)
                codes = [item.topic_code for item in relations]
                if len(codes) != len(set(codes)):
                    errors.append(f"{topic.code}: duplicate {field}")
                for relation in relations:
                    other = by_code.get(relation.topic_code)
                    if other is None or other.code == topic.code:
                        errors.append(f"{topic.code}: invalid reference {relation.topic_code}")
                        continue
                    if relation.status != "ACTIVE" or topic.status != "PUBLISHED":
                        continue
                    if other.status != "PUBLISHED":
                        continue
                    target[topic.code].add(other.code)
        for code, neighbors in similars.items():
            for other in neighbors:
                if code not in similars[other]:
                    errors.append(f"Similarity must be symmetric: {code} <-> {other}")
                else:
                    left = next(r for r in by_code[code].similars if r.topic_code == other)
                    right = next(r for r in by_code[other].similars if r.topic_code == code)
                    if left.weight != right.weight:
                        errors.append(f"Similarity weight differs: {code} <-> {other}")
        dependents = {code: set() for code in by_code}
        indegree = {code: len(values) for code, values in prerequisites.items()}
        for code, values in prerequisites.items():
            for prerequisite in values:
                dependents[prerequisite].add(code)
        queue = []
        for code, count in indegree.items():
            if count == 0:
                heappush(queue, code)
        order = []
        while queue:
            code = heappop(queue)
            order.append(code)
            for dependent in sorted(dependents[code]):
                indegree[dependent] -= 1
                if indegree[dependent] == 0:
                    heappush(queue, dependent)
        if len(order) != len(by_code):
            errors.append("Prerequisite cycle: " + ", ".join(sorted(code for code, n in indegree.items() if n)))
        if errors:
            raise HTTPException(status_code=422, detail=errors)
        content = [{
            "code": topic.code, 
            "specialty_code": topic.specialty_code,
            "status": topic.status,
            "graph_version": topic.graph_version,
            "competency_refs": sorted([r.model_dump(mode="json") for r in topic.competency_refs],
                                      key=lambda r: (r["framework_id"], r["framework_version"], r["competency_code"])),
            "prerequisites": [r.model_dump() for r in topic.prerequisites],
            "similars": [r.model_dump() for r in topic.similars]
            } for topic in sorted(topics, key=lambda item: item.code)]
        version = sha256(json.dumps(content, sort_keys=True).encode()).hexdigest()
        return TopicGraph(by_code, prerequisites, similars, order, version)

    async def prepare_change(self, candidate: TrainingKnowledgeTopic, previous_code: str | None = None):
        topics = await TrainingKnowledgeTopic.find_all().to_list()
        if previous_code and previous_code != candidate.code:
            for topic in topics:
                if any(r.topic_code == previous_code for r in topic.prerequisites + topic.similars):
                    raise HTTPException(status_code=409, detail="Cannot rename a referenced topic")
        if any(topic.code == candidate.code and topic.id != candidate.id for topic in topics):
            raise HTTPException(status_code=409, detail="KnowledgeTopic code already exists")
        peers = []
        for topic in topics:
            if topic.id == candidate.id:
                continue
            before = [r.model_dump() for r in topic.similars]
            topic.similars = [r for r in topic.similars
                                    if r.topic_code not in {candidate.code, previous_code}]
            reciprocal = next((r for r in candidate.similars if r.topic_code == topic.code), None)
            if reciprocal is not None:
                topic.similars.append(reciprocal.model_copy(update={"topic_code": candidate.code}))
            if before != [r.model_dump() for r in topic.similars]:
                if topic.status != "DRAFT":
                    raise HTTPException(409, "Related published or archived topics cannot be edited; copy a new version")
                peers.append(topic)
        self.build([topic for topic in topics if topic.id != candidate.id] + [candidate])
        return peers

    async def save_peers(self, peers):
        from datetime import datetime, timezone
        for topic in peers:
            result = await topic.get_motor_collection().update_one(
                {"_id": topic.id, "status": "DRAFT", "updated_at": topic.updated_at},
                {"$set": {"similars": [r.model_dump() for r in topic.similars], "updated_at": datetime.now(timezone.utc)}},
            )
            if not result.matched_count:
                raise HTTPException(409, "Related topic changed or was published")
