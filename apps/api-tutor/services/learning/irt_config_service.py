from datetime import datetime, timezone
from fastapi import HTTPException
from beanie.odm.utils.encoder import Encoder
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models.learning_irt import IRTItem, IRTNode, IRTPolicy
from models.training.competency_framework import TrainingCompetencyFramework
from models.training.knowledge_topic import TrainingKnowledgeTopic
from models.theory_test.question import TheoryQuestion, QuestionType
from models.clinical.case_minicex_config import ClinicalCaseMiniCEXConfig
from services.learning.profile_calculator import competency_key


MODELS = {
    "framework": TrainingCompetencyFramework, 
    "domain": TrainingCompetencyFramework,
    "competency": TrainingCompetencyFramework, 
    "topic": TrainingKnowledgeTopic,
    "question": TheoryQuestion, 
    "minicex_observation": ClinicalCaseMiniCEXConfig,
}


def require_draft(document):
    if document.status != "DRAFT":
        raise HTTPException(409, "Only DRAFT documents can be edited; copy a new version")

async def get_document(model, identifier):
    oid = parse_object_id(identifier)
    if oid is None:
        raise HTTPException(422, "Invalid document ID")
    document = await model.get(oid)
    if document is None:
        raise HTTPException(404, "Document not found")
    return document

def tree_node(kind, document, code, name, irt, children=None, **metadata):
    return {"kind": kind, 
            "document_id": str(document.id), 
            "code": code, "name": name,
            "version": document.version if hasattr(document, "version") else document.graph_version,
            "updated_at": document.updated_at, 
            "status": document.status,
            "irt": irt.model_dump() if irt else None,
            "children": children or [], **metadata
        }


async def get_tree(framework_id):
    framework = await get_document(TrainingCompetencyFramework, framework_id)
    codes = [c.code for d in framework.domain_competencies for c in d.competencies]
    topics = await TrainingKnowledgeTopic.find({"competencies.key.competency_code": {"$in": codes}}).sort("code").to_list()
    domains = []
    for domain in framework.domain_competencies:
        competencies = []
        for competency in domain.competencies:
            key = competency.code
            topic_nodes = []
            for topic in topics:
                relation = next((ref for ref in topic.competencies if competency_key(ref) == key), None)
                if relation is None:
                    continue
                topic_nodes.append(
                    tree_node("topic", topic, topic.code, topic.name, relation.irt,
                                competency_code=relation.key.competency_code
                            )
                        )
            competencies.append(tree_node("competency", framework, competency.code, competency.name,
                                          competency.irt, topic_nodes, competency_type=competency.type))
        domains.append(tree_node("domain", framework, domain.code, domain.name, domain.irt, competencies))
    return tree_node("framework", framework, framework.code, framework.name, framework.irt, domains)

async def apply_framework_model_version(item, refs):
    if item is None:
        return None
    if not refs:
        raise HTTPException(422, "IRT requires a competency framework reference")
    frameworks = await TrainingCompetencyFramework.find({"domain_competencies.competencies.code": {"$in": refs}}).to_list()
    versions = {f.irt.model_version for f in frameworks if f.irt}
    if len(versions) != 1:
        raise HTTPException(422, "Item requires competencies with one configured IRT model version")
    return item.model_copy(update={"model_version": versions.pop()})


async def configure(kind, document_id, request, node_code=None):
    node_code = node_code or getattr(request, "node_code", None)
    if kind not in MODELS:
        raise HTTPException(422, "Unsupported IRT resource; clinical IRT belongs to a case config")
    document = await get_document(MODELS[kind], document_id)
    require_draft(document)
    parameter_type = IRTPolicy if kind == "framework" else IRTItem if kind in ("question", "minicex_observation") else IRTNode
    if request.irt is not None and not isinstance(request.irt, parameter_type):
        raise HTTPException(422, f"{kind} requires {parameter_type.__name__}")
    value = request.irt.model_dump() if request.irt else None
    changes = {}
    target = document
    if kind in ("domain", "competency"):
        nodes = document.domain_competencies if kind == "domain" else [c for d in document.domain_competencies for c in d.competencies]
        target = next((node for node in nodes if node.code == node_code), None)
        field = "domain_competencies"
    elif kind == "topic":
        ref = request.competency_code
        if ref is None:
            raise HTTPException(422, "Topic IRT requires competency_code")
        field = "competencies"
        target = next((relation for relation in document.competencies
                       if competency_key(relation) == competency_key(ref)), None)
    elif kind in ("minicex_observation",):
        field = "observations"
        target = next((o for o in document.observations if o.code == node_code), None)
    if target is None:
        raise HTTPException(404, "Node not found")
    if isinstance(request.irt, IRTItem):
        item = request.irt
        if kind == "question":
            expected_model = "2pl" if document.content.type == QuestionType.MCQ else "gpcm"
            topics = [key.topic_code for key in document.topic_competencies]
            levels = [1, 2, 3, 4] if expected_model == "gpcm" else []
        else:
            expected_model = "gpcm"
            topics = [key.topic_code for key in target.topic_competencies]
            levels = item.score_values
        if item.model != expected_model or (item.model == "gpcm" and item.score_values != levels):
            raise HTTPException(422, "IRT model or score_values do not match the item scale")
        if not topics:
            raise HTTPException(422, "IRT requires at least one topic")
        linked_topics = await TrainingKnowledgeTopic.find({"code": {"$in": topics}}).to_list()
        if {topic.code for topic in linked_topics} != set(topics):
            raise HTTPException(422, "Item topics must exist")
        allowed = {(r.key.topic_code, r.key.competency_code) for topic in linked_topics for r in topic.competencies}
        if any((key.topic_code, key.competency_code) not in allowed for key in target.topic_competencies):
            raise HTTPException(422, "Each item topic must share a competency with the item")
    if isinstance(request.irt, IRTItem):
        value = (await apply_framework_model_version(request.irt, [key.competency_code for key in target.topic_competencies])).model_dump()
    elif kind == "framework" and request.irt is not None:
        value["model_version"] = document.irt.model_version if document.irt else f"{document.code}-v{document.version}"
    if target is document:
        changes["irt"] = value
    else:
        if kind == "domain":
            index = document.domain_competencies.index(target)
            path = f"domain_competencies.{index}.irt"
        elif kind == "competency":
            path = next(f"domain_competencies.{i}.competencies.{j}.irt"
                        for i, domain in enumerate(document.domain_competencies)
                        for j, competency in enumerate(domain.competencies) if competency is target)
        elif kind == "minicex_observation":
            path = f"observations.{document.observations.index(target)}.irt"
        else:
            path = f"{field}.{getattr(document, field).index(target)}.irt"
        changes[path] = value
    stamp = datetime.now(timezone.utc)
    changes["updated_at"] = stamp
    query = {"_id": document.id, "status": "DRAFT", "updated_at": document.updated_at}
    update = {"$set": changes}
    if kind in ("minicex_observation",):
        query.update(bank_revision=document.bank_revision, approved_at=None, is_used=False)
        update["$inc"] = {"bank_revision": 1}
    result = await MODELS[kind].get_motor_collection().update_one(
        query, update,
    )
    if not result.matched_count:
        raise HTTPException(409, "Configuration changed or was published; retry on a DRAFT document")
    return {
        "document_id": str(document.id), 
        "node_code": node_code, 
        "irt": value,
        **({"competency_code": request.competency_code} if kind == "topic" else {}),
        "status": "DRAFT", 
        "updated_at": stamp
    }


async def set_status(kind, document_id, status):
    model = MODELS[kind]
    document = await get_document(model, document_id)
    transitions = {"DRAFT": {"PUBLISHED"}, "PUBLISHED": {"ARCHIVED"}, "ARCHIVED": {"PUBLISHED"}}
    if status != document.status and status not in transitions.get(document.status, set()):
        raise HTTPException(409, "Invalid status transition; copy a new version to edit published content")
    updated = await model.get_motor_collection().find_one_and_update(
        {"_id": document.id, "status": document.status, "updated_at": document.updated_at},
        {"$set": {"status": status, "updated_at": datetime.now(timezone.utc)}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        raise HTTPException(409, "Document changed; retry")
    return model.model_validate(updated)


async def copy_version(kind, document_id, request):
    model = MODELS[kind]
    source = await get_document(model, document_id)
    values = source.model_dump(exclude={"id", "revision_id"})
    code = request.code or source.code
    if kind in ("question", "topic") and code == source.code:
        raise HTTPException(422, "A new code is required because this resource has unique codes")
    if kind == "framework":
        if request.version is not None and (not isinstance(request.version, int) or request.version < 1):
            raise HTTPException(422, "Framework version must be a positive integer")
        from services.training.competency_framework_service import framework_code
        latest = await model.find({"major_specialty": source.major_specialty}).sort("-version").first_or_none()
        values["version"] = request.version or (latest.version + 1 if latest else 1)
        code = framework_code(source.major_specialty, values["version"])
    elif kind == "question":
        values["version"] = 1
    else:
        values.update(graph_version=1, similars=[])
    values.update(code=code, status="DRAFT", created_at=datetime.now(timezone.utc), updated_at=None)
    if kind == "question":
        values["updated_at"] = values["created_at"]
    if kind == "framework" and values.get("irt"):
        values["irt"]["model_version"] = f"{code}-v{values['version']}"
    document = model(**values)
    try:
        await document.insert()
    except DuplicateKeyError as error:
        raise HTTPException(409, "Code/version already exists") from error
    return document
