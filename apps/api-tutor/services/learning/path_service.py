from core.objectid import parse_object_id
from models.user import User
from models import LearningProfile, LearningPathStep
from schemas.tutor.learning_profile import LearningProfileResponse, UserInfo
from services.learning.profile_service import get_profiles_by_class_id
from models.theory_test.test import TheoryTest
from models.clinical.case_minicex_config import ClinicalCaseMiniCEXConfig
from models.clinical.case_cbd_config import ClinicalCaseCBDConfig
from models.training.competency_framework import TrainingCompetencyFramework
from models.knowledge_document import KnowledgeDocument

LEARNING_PATH_N = 1
LEARNING_PATH_LEVEL_THRESHOLD = 3

def assessed_level(node):
    if node.estimate.status == "below_first_milestone":
        return 0
    return node.level

async def generate_learning_path(profile, graph):
    if not any(assessed_level(competency) is not None
               for framework in profile.framework_progress
               for domain in framework.domain_competencies
               for competency in domain.competencies):
        return []

    candidates = []
    for framework in profile.framework_progress:
        for domain in framework.domain_competencies:
            for competency in domain.competencies:
                topics = [topic for topic in competency.topic_progress
                          if topic.topic_code in graph.topics
                          and graph.topics[topic.topic_code].status == "PUBLISHED"
                          and assessed_level(topic) is not None
                          and assessed_level(topic) < LEARNING_PATH_LEVEL_THRESHOLD
                          and (not profile.specialty_code
                               or graph.topics[topic.topic_code].specialty_code == profile.specialty_code)]
                if topics:
                    weakest = min(topics, key=lambda topic: (assessed_level(topic), topic.topic_code))
                    candidates.append((framework, competency, weakest))
    candidates.sort(key=lambda item: (
        item[1].level or 0, item[2].level or 0,
        str(item[0].framework_id), item[0].framework_version, item[1].competency_code,
    ))

    paths = []
    for framework, competency, weak_topic in candidates[:LEARNING_PATH_N]:
        codes = {weak_topic.topic_code, *graph.similars[weak_topic.topic_code]}
        pending = [weak_topic.topic_code]
        prerequisites = set()
        while pending:
            for code in graph.prerequisites[pending.pop()]:
                if code not in prerequisites:
                    prerequisites.add(code)
                    pending.append(code)
        codes.update(prerequisites)
        levels = {topic.topic_code: assessed_level(topic) for topic in competency.topic_progress}
        topic_codes = [code for code in graph.topological_order
                       if code in codes and levels.get(code) is not None
                       and levels[code] < LEARNING_PATH_LEVEL_THRESHOLD]
        pair_match = {"$elemMatch": {"topic_code": {"$in": topic_codes}, "competency_code": competency.competency_code}}
        tests = await TheoryTest.find({
            "is_active": True, "questions.topic_competencies": pair_match,
        }).sort("code").to_list()
        minicex = await ClinicalCaseMiniCEXConfig.find({
            "status": "PUBLISHED", "observations.topic_competencies": pair_match,
        }).sort([("code", 1), ("version", 1)]).to_list()
        cbd = await ClinicalCaseCBDConfig.find({
            "status": "PUBLISHED", "questions.topic_competency": {"$elemMatch": {
                "topic_code": {"$in": topic_codes}, "competency_code": competency.competency_code}},
        }).sort([("code", 1), ("version", 1)]).to_list()

        topic_obj = graph.topics.get(weak_topic.topic_code)
        topic_name = topic_obj.name if topic_obj else weak_topic.topic_code
        competency_name = None
        fw_doc = await TrainingCompetencyFramework.get(framework.framework_id)
        if fw_doc:
            for d in fw_doc.domain_competencies:
                for c in d.competencies:
                    if c.code == competency.competency_code:
                        competency_name = c.name
                        break
                if competency_name:
                    break

        wikipage_info = None
        try:
            from routes.kg_api import get_neo4j_driver
            driver = get_neo4j_driver()
            with driver.session() as session:
                kg_res = session.run("""
                    MATCH (t:Topic {id: $topic_code})-[:HAS_WIKIPAGE]->(w:Wikipage)
                    OPTIONAL MATCH (w)-[:CITES]->(d:Document)
                    OPTIONAL MATCH (w)-[:EMBEDS]->(img:Image)
                    RETURN w.id AS wiki_id, w.title AS title, w.summary AS summary,
                           w.why_reason AS why_reason, w.prerequisites AS prerequisites,
                           w.minio_url AS minio_url, w.content_markdown AS content,
                           d.id AS doc_id, d.title AS doc_title, d.src AS doc_src,
                           collect(DISTINCT {id: img.id, url: img.url, caption: img.caption}) AS images
                """, topic_code=weak_topic.topic_code).single()
                if kg_res:
                    wikipage_info = dict(kg_res)
        except Exception:
            wikipage_info = None

        reading_materials = []
        if wikipage_info:
            reading_materials.append({
                "id": str(wikipage_info.get("wiki_id") or "wiki"),
                "title": f"Bài giảng tổng quan (Wiki): {wikipage_info.get('title') or topic_name}",
                "category": "WIKIPAGE",
                "publisher": "Kho tri thức ĐH Y Hà Nội",
                "raw_file_name": wikipage_info.get("minio_url", ""),
                "summary": wikipage_info.get("summary", ""),
                "content_markdown": wikipage_info.get("content", ""),
                "images": wikipage_info.get("images", [])
            })
            if wikipage_info.get("doc_title"):
                reading_materials.append({
                    "id": str(wikipage_info.get("doc_id") or "doc"),
                    "title": str(wikipage_info.get("doc_title")),
                    "category": "GIAO_TRINH",
                    "publisher": "Bộ môn",
                    "raw_file_name": str(wikipage_info.get("doc_src") or "")
                })
        else:
            docs = await KnowledgeDocument.find().limit(3).to_list()
            for d in docs:
                reading_materials.append({
                    "id": str(d.id),
                    "title": d.title,
                    "category": d.category.value if hasattr(d.category, "value") else str(d.category),
                    "publisher": d.publisher or "Bộ môn",
                    "raw_file_name": d.raw_file_name
                })

        prereq_names = [graph.topics[c].name for c in prerequisites if c in graph.topics]
        if wikipage_info and wikipage_info.get("prerequisites"):
            for p_code in wikipage_info["prerequisites"]:
                if p_code in graph.topics:
                    prereq_names.append(graph.topics[p_code].name)
                elif p_code not in prereq_names:
                    prereq_names.append(p_code)

        current_lvl = competency.level if competency.level is not None else 0

        if wikipage_info and wikipage_info.get("why_reason"):
            why_reason = f"Đánh giá năng lực tiêu chí '{competency_name or competency.competency_code}' (Mức {current_lvl}/5): {wikipage_info['why_reason']}"
        else:
            why_reason = (
                f"Dựa trên đánh giá năng lực hiện tại, bạn đang ở Mức {current_lvl}/5 đối với tiêu chí '{competency_name or competency.competency_code}'. "
                f"Hệ thống phát hiện lỗ hổng kiến thức ở chủ đề '{topic_name}'"
            )
            if prereq_names:
                why_reason += f", bao gồm các kiến thức nền tảng: {', '.join(prereq_names[:2])}."
            else:
                why_reason += ", cần được củng cố ngay."

        target_lvl = min(current_lvl + 1, 5)
        next_step_action = (
            f"Sau khi hoàn thành bước học này và đạt điểm chuẩn trong các ca thực hành/bài kiểm tra, "
            f"bạn sẽ nâng năng lực lên Mức {target_lvl} và mở khóa sang ca bệnh lâm sàng phức tạp hơn."
        )

        def summary(document, kind):
            return {"id": str(document.id), "code": document.code, "title": document.title,
                    "version": document.version, "type": kind}

        paths.append({
            "title": f"Củng cố năng lực: {competency_name or competency.competency_code}",
            "topic": topic_name,
            "description": why_reason,
            "weak_competency": {
                "competency_code": competency.competency_code,
                "competency_name": competency_name,
                "level": competency.level
            },
            "weak_topic": {
                "topic_code": weak_topic.topic_code,
                "topic_name": topic_name,
                "level": weak_topic.level
            },
            "topic_codes": topic_codes,
            "prerequisites": prereq_names,
            "why_reason": why_reason,
            "next_step": next_step_action,
            "reading_materials": reading_materials,
            "theory_tests": [summary(test, "theory_test") for test in tests],
            "assessments": [summary(config, kind) for kind, configs in
                            (("mini_cex", minicex), ("cbd", cbd)) for config in configs],
        })
    return paths

async def get_individual_path(profile_id: str, db):
    profile_oid = parse_object_id(profile_id)
    if profile_oid is None:
        return []

    profile = await LearningProfile.get_motor_collection().find_one({"_id": profile_oid}, {"path_steps": 1})
    if not profile:
        return []

    return sorted([LearningPathStep.model_validate(step) for step in profile.get("path_steps", [])],
                  key=lambda step: step.step_order)


async def get_class_path_aggregate(class_id: str, db):
    profiles = await get_profiles_by_class_id(class_id, db)
    aggregate_data = []

    for profile in profiles:
        user = await User.get(profile.user_id)
        if user:
            user_info = UserInfo(id=user.id, full_name=user.full_name, role=user.role.value)
            profile_resp = LearningProfileResponse(
                id=profile.id,
                user_id=profile.user_id,
                specialty_code=profile.specialty_code,
                **profile.model_dump(include={"framework_progress"}),
                user_info=user_info,
                created_at=profile.created_at,
                updated_at=profile.updated_at,
            )
            aggregate_data.append({
                "profile": profile_resp,
                "current_path": sorted(profile.path_steps, key=lambda step: step.step_order),
            })

    return aggregate_data
