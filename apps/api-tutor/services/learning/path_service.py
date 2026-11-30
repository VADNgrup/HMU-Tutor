from core.objectid import parse_object_id
from models.user import User
from models import LearningProfile
from models.tutor.learning_profile import LearningPath
from schemas.tutor.learning_profile import (
    LearningProfileResponse,
    UserInfo,
    LongTermCurriculumPathResponse,
    CourseInCurriculum,
    TopicInCurriculum,
    TopicActivityItem,
    AICurriculumAdvice,
    CompetencyTreeNode,
)
from pydantic import BaseModel
from services.llm.dependencies import get_llm_client
from services.llm.types import LLMRequest, LLMMessage, MessageRole

class NextMilestoneAIAnalysis(BaseModel):
    rationale: str
    key_learning_points: list[str]
    upcoming_activities: list[str]
from services.learning.profile_service import get_profiles_by_class_id
from models.training.curriculum import TrainingCurriculum
from models.training.knowledge_topic import TrainingKnowledgeTopic
from models.theory_test.test import TheoryTest
from models.clinical.case_minicex_config import ClinicalCaseMiniCEXConfig
from models.clinical.case_cbd_config import ClinicalCaseCBDConfig
from models.training.competency_framework import TrainingCompetencyFramework
from models.knowledge_document import KnowledgeDocument

LEARNING_PATH_N = 1

def assessed_level(node):
    if node.estimate.status == "below_first_milestone":
        return 0
    return node.level

def summary(document, kind):
    return {"id": str(document.id), "code": document.code, "title": document.title,
            "version": document.version, "type": kind}

async def related_assessments(competency_code, topic_codes=None):
    assessments = []
    for model, kind, field in (
        (ClinicalCaseMiniCEXConfig, "mini_cex", "observations.topic_competencies"),
        (ClinicalCaseCBDConfig, "cbd", "questions.topic_competency"),
    ):
        match = ({f"skills.{competency_code}": {"$exists": True}} if topic_codes is None else {
            field: {"$elemMatch": {"topic_code": {"$in": topic_codes}, "competency_code": competency_code}}})
        configs = await model.find({"status": "PUBLISHED", **match}).sort([("code", 1), ("version", -1)]).to_list()
        latest = {}
        for config in configs:
            latest.setdefault(config.code, config)
        assessments.extend(summary(config, kind) for config in latest.values())
    return assessments

async def generate_learning_path(profile, graph):
    candidates = {"reinforcement": [], "unassessed": []}
    topic_order = {code: index for index, code in enumerate(graph.topological_order)}
    for framework in profile.framework_progress:
        fw_doc = await TrainingCompetencyFramework.get(framework.framework_id)
        if fw_doc is None:
            continue
        definitions = {c.code: c for d in fw_doc.domain_competencies for c in d.competencies}
        for domain in framework.domain_competencies:
            for competency in domain.competencies:
                definition = definitions.get(competency.competency_code)
                level = assessed_level(competency)
                if definition is None:
                    continue
                if definition.type == "SKILL":
                    section = "unassessed" if level is None else "reinforcement"
                    candidates[section].append((framework, competency, None, definition))
                    continue
                topics = [topic for topic in competency.topic_progress
                          if topic.topic_code in graph.topics
                          and graph.topics[topic.topic_code].status == "PUBLISHED"
                          and (not profile.specialty_code
                               or graph.topics[topic.topic_code].specialty_code == profile.specialty_code)]
                for section in candidates:
                    eligible = [topic for topic in topics if
                                (level is None or assessed_level(topic) is None) == (section == "unassessed")]
                    if eligible:
                        weakest = min(eligible, key=lambda topic: (
                            assessed_level(topic) is not None, assessed_level(topic) or 0,
                            topic_order[topic.topic_code], topic.topic_code))
                        candidates[section].append((framework, competency, weakest, definition))
    for items in candidates.values():
        items.sort(key=lambda item: (
            assessed_level(item[1]) is not None, assessed_level(item[1]) or 0,
            assessed_level(item[2]) if item[2] is not None and assessed_level(item[2]) is not None else 0,
            str(item[0].framework_id), item[0].framework_version, item[1].competency_code,
        ))

    paths = {section: [] for section in candidates}
    selected = [(section, item) for section, items in candidates.items() for item in items[:LEARNING_PATH_N]]
    for section, (framework, competency, weak_topic, definition) in selected:
        competency_name = definition.name
        if definition.type == "SKILL":
            unassessed = section == "unassessed"
            reason = (f"Chưa xác định mức kỹ năng '{competency_name}'; cần thêm đánh giá." if unassessed else
                      f"Cần củng cố kỹ năng '{competency_name}' (Mức {assessed_level(competency)}/5).")
            paths[section].append({
                "title": f"{'Đánh giá' if unassessed else 'Củng cố'} năng lực: {competency_name}", "topic": competency_name,
                "description": reason, 
                "why_reason": reason,
                "weak_competency": {
                    "competency_code": competency.competency_code,
                    "competency_name": competency_name, 
                    "level": assessed_level(competency)
                },
                "topic_codes": [], 
                "prerequisites": [], 
                "reading_materials": [],
                "next_step": "Thực hiện các bài Mini-CEX và CBD gắn với kỹ năng này.",
                "next_milestone": None, 
                "unlocked_topics": [], 
                "theory_tests": [],
                "assessments": await related_assessments(competency.competency_code),
            })
            continue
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
                       if code in codes and code in levels and
                       ((levels[code] is None) == (section == "unassessed") or code == weak_topic.topic_code)]
        pair_match = {"$elemMatch": {"topic_code": {"$in": topic_codes}, "competency_code": competency.competency_code}}
        tests = await TheoryTest.find({
            "is_active": True, "questions.topic_competencies": pair_match,
        }).sort("code").to_list()
        assessments = await related_assessments(competency.competency_code, topic_codes)

        topic_obj = graph.topics.get(weak_topic.topic_code)
        topic_name = topic_obj.name if topic_obj else weak_topic.topic_code
        if section == "unassessed":
            reason = f"Cần thêm đánh giá cho '{competency_name}' ở chủ đề '{topic_name}'."
            paths[section].append({
                "title": f"Đánh giá năng lực: {competency_name}", "topic": topic_name,
                "description": reason, 
                "why_reason": reason,
                "weak_competency": {
                    "competency_code": competency.competency_code,
                    "competency_name": competency_name, 
                    "level": assessed_level(competency)
                },
                "weak_topic": {
                    "topic_code": weak_topic.topic_code, 
                    "topic_name": topic_name,
                    "level": assessed_level(weak_topic)
                },
                "topic_codes": topic_codes, 
                "prerequisites": [], 
                "reading_materials": [],
                "next_step": "Thực hiện bài đánh giá để xác định năng lực ở chủ đề này.",
                "next_milestone": None, 
                "unlocked_topics": [],
                "theory_tests": [summary(test, "theory_test") for test in tests], 
                "assessments": assessments,
            })
            continue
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
            f"bạn sẽ nâng năng lực lên Mức {target_lvl} và mở khóa các chuyên đề kế tiếp trong chương trình học."
        )

        unlocked_topics = []
        next_milestone = None
        try:
            curric_query = {}
            if getattr(profile, "specialty_code", None):
                curric_query["specialty_code"] = profile.specialty_code
            curriculum = await TrainingCurriculum.find_one(curric_query)
            if curriculum and curriculum.courses:
                weak_code = weak_topic.topic_code
                courses = curriculum.courses
                next_code_items = []
                for i, c in enumerate(courses):
                    tcs = c.topic_codes or []
                    if weak_code in tcs:
                        idx = tcs.index(weak_code)
                        for tc in tcs[idx + 1:]:
                            next_code_items.append({"topic_code": tc, "course_name": c.name, "course_code": c.code})
                        if i + 1 < len(courses):
                            next_c = courses[i + 1]
                            for tc in (next_c.topic_codes or []):
                                next_code_items.append({"topic_code": tc, "course_name": next_c.name, "course_code": next_c.code})
                        break

                if not next_code_items:
                    for c in courses[:2]:
                        for tc in (c.topic_codes or []):
                            if tc != weak_code:
                                next_code_items.append({"topic_code": tc, "course_name": c.name, "course_code": c.code})

                for item in next_code_items[:4]:
                    top_obj = graph.topics.get(item["topic_code"])
                    top_name = top_obj.name if top_obj else item["topic_code"]
                    unlocked_topics.append({
                        "topic_code": item["topic_code"],
                        "topic_name": top_name,
                        "course_name": item["course_name"],
                        "course_code": item["course_code"],
                        "target_level": target_lvl,
                        "status": "LOCKED",
                    })

                if unlocked_topics:
                    primary_next = unlocked_topics[0]
                    ai_analysis = None
                    try:
                        llm = get_llm_client("learning_path")
                        ai_prompt = f"""Bạn là Cố vấn Y khoa AI của ĐH Y Hà Nội.
Học viên đang hoàn thành lộ trình củng cố chuyên đề: '{topic_name}' (Mã: {weak_topic.topic_code}).
Chuyên đề kế tiếp theo khung chương trình là: '{primary_next['topic_name']}' (Mã: {primary_next['topic_code']}, Học phần: {primary_next['course_name']}).
Hãy phân tích:
1. 'rationale': Giải thích ngắn gọn (khoảng 2 câu) vì sao chuyên đề này là bước tiếp theo logic và liên kết thế nào với chuyên đề vừa học.
2. 'key_learning_points': 2-3 điểm kiến thức/kỹ năng lâm sàng trọng tâm của chuyên đề này.
3. 'upcoming_activities': 2 hoạt động thực hành/kiểm tra đang chờ đón (ví dụ: ca Mini-CEX, trắc nghiệm tình huống, bài thảo luận CBD).
"""
                        req = LLMRequest(
                            messages=[
                                LLMMessage(role=MessageRole.SYSTEM, content="Bạn là cố vấn đào tạo y khoa chuyên sâu."),
                                LLMMessage(role=MessageRole.USER, content=ai_prompt),
                            ],
                            temperature=0.3,
                        )
                        res = await llm.generate_structured(req, NextMilestoneAIAnalysis)
                        ai_analysis = res.value.model_dump()
                    except Exception:
                        ai_analysis = {
                            "rationale": f"Chuyên đề {primary_next['topic_name']} là bước phát triển năng lực tiếp theo trong học phần {primary_next['course_name']}, giúp liên kết và chẩn đoán phân biệt chặt chẽ với {topic_name}.",
                            "key_learning_points": [
                                f"Nguyên lý bệnh sinh và tiêu chuẩn chẩn đoán {primary_next['topic_name']}",
                                "Phân tầng nguy cơ và phác đồ xử trí can thiệp lâm sàng",
                            ],
                            "upcoming_activities": [
                                f"Bài kiểm tra trắc nghiệm tình huống chẩn đoán {primary_next['topic_name']}",
                                "Ca mô phỏng lâm sàng xử trí tình huống khẩn cấp",
                            ],
                        }

                    next_milestone = {
                        "topic_code": primary_next["topic_code"],
                        "topic_name": primary_next["topic_name"],
                        "course_name": primary_next["course_name"],
                        "course_code": primary_next["course_code"],
                        "target_level": target_lvl,
                        "status": "LOCKED",
                        "rationale": ai_analysis.get("rationale", ""),
                        "key_learning_points": ai_analysis.get("key_learning_points", []),
                        "upcoming_activities": ai_analysis.get("upcoming_activities", []),
                    }
        except Exception:
            unlocked_topics = []
            next_milestone = None

        paths[section].append({
            "title": f"Củng cố năng lực: {competency_name or competency.competency_code}",
            "topic": topic_name,
            "description": why_reason,
            "weak_competency": {
                "competency_code": competency.competency_code,
                "competency_name": competency_name,
                "level": assessed_level(competency)
            },
            "weak_topic": {
                "topic_code": weak_topic.topic_code,
                "topic_name": topic_name,
                "level": assessed_level(weak_topic)
            },
            "topic_codes": topic_codes,
            "prerequisites": prereq_names,
            "why_reason": why_reason,
            "next_step": next_step_action,
            "next_milestone": next_milestone,
            "unlocked_topics": unlocked_topics,
            "reading_materials": reading_materials,
            "theory_tests": [summary(test, "theory_test") for test in tests],
            "assessments": assessments,
        })
    return paths

async def get_individual_path(profile_id: str, db):
    profile_oid = parse_object_id(profile_id)
    if profile_oid is None:
        return []

    profile = await LearningProfile.get_motor_collection().find_one({"_id": profile_oid}, {"path_steps": 1})
    if not profile:
        return []

    return LearningPath.model_validate(profile.get("path_steps", {})).all_steps()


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
                "current_path": profile.path_steps.all_steps(),
            })

    return aggregate_data


async def get_long_term_curriculum_path(
    user_id: str, specialty_code: str | None = None, with_ai: bool = False
) -> LongTermCurriculumPathResponse | None:
    user_oid = parse_object_id(user_id)
    if user_oid is None:
        return None

    profile = await LearningProfile.find_one({"user_id": user_oid})
    target_specialty = specialty_code or (profile.specialty_code if profile else None) or "RESP"

    curriculum = await TrainingCurriculum.find_one(
        {"specialty_code": target_specialty, "is_active": True}
    )
    if not curriculum:
        curriculum = await TrainingCurriculum.find_one({"specialty_code": target_specialty})
    if not curriculum:
        curriculum = await TrainingCurriculum.find_one({"is_active": True})
    if not curriculum:
        return None

    all_topic_codes = [code for c in curriculum.courses for code in c.topic_codes]
    topics_list = await TrainingKnowledgeTopic.find(
        {"code": {"$in": all_topic_codes}}
    ).to_list()
    topics_map = {t.code: t for t in topics_list}

    # Lấy thông tin mapping tên năng lực từ khung năng lực
    competency_names_map: dict[str, str] = {}
    frameworks_list = await TrainingCompetencyFramework.find().to_list()
    for fw in frameworks_list:
        for domain in fw.domain_competencies:
            for comp in domain.competencies:
                if comp.code:
                    competency_names_map[comp.code] = comp.name

    # Lấy danh sách bài thi lý thuyết, Mini-CEX và CBD liên quan tới từng topic
    active_tests = await TheoryTest.find({"is_active": True, "topic_code": {"$in": all_topic_codes}}).to_list()
    topic_tests_map: dict[str, list[dict[str, str]]] = {}
    for t in active_tests:
        if t.topic_code:
            topic_tests_map.setdefault(t.topic_code, []).append({
                "id": str(t.id), "code": t.code or str(t.id), "title": t.title, "type": "theory_test"
            })

    published_minicex = await ClinicalCaseMiniCEXConfig.find({"status": "PUBLISHED"}).sort([("code", 1), ("version", -1)]).to_list()
    topic_minicex_map: dict[str, list[dict[str, str]]] = {}
    seen_mc = set()
    for mc in published_minicex:
        if mc.code in seen_mc:
            continue
        seen_mc.add(mc.code)
        for obs in getattr(mc, "observations", []):
            for tc in getattr(obs, "topic_competencies", []):
                t_code = tc.topic_code if hasattr(tc, "topic_code") else tc.get("topic_code") if isinstance(tc, dict) else None
                if t_code and t_code in all_topic_codes:
                    if not any(item["id"] == str(mc.id) for item in topic_minicex_map.get(t_code, [])):
                        topic_minicex_map.setdefault(t_code, []).append({
                            "id": str(mc.id), "code": mc.code, "title": mc.title, "type": "mini_cex"
                        })

    published_cbd = await ClinicalCaseCBDConfig.find({"status": "PUBLISHED"}).sort([("code", 1), ("version", -1)]).to_list()
    topic_cbd_map: dict[str, list[dict[str, str]]] = {}
    seen_cbd = set()
    for cbd in published_cbd:
        if cbd.code in seen_cbd:
            continue
        seen_cbd.add(cbd.code)
        for q in getattr(cbd, "questions", []):
            tc_list = getattr(q, "topic_competency", [])
            if not isinstance(tc_list, list):
                tc_list = [tc_list] if tc_list else []
            for tc in tc_list:
                t_code = tc.topic_code if hasattr(tc, "topic_code") else tc.get("topic_code") if isinstance(tc, dict) else None
                if t_code and t_code in all_topic_codes:
                    if not any(item["id"] == str(cbd.id) for item in topic_cbd_map.get(t_code, [])):
                        topic_cbd_map.setdefault(t_code, []).append({
                            "id": str(cbd.id), "code": cbd.code, "title": cbd.title, "type": "cbd"
                        })

    user_topic_levels: dict[str, int | None] = {}
    if profile and profile.framework_progress:
        for fw in profile.framework_progress:
            for domain in fw.domain_competencies:
                for comp in domain.competencies:
                    for tp in comp.topic_progress:
                        if tp.topic_code not in user_topic_levels or (
                            tp.level is not None
                            and (user_topic_levels[tp.topic_code] is None or tp.level > user_topic_levels[tp.topic_code])
                        ):
                            user_topic_levels[tp.topic_code] = tp.level

    courses_resp: list[CourseInCurriculum] = []
    total_curriculum_topics = 0
    total_completed_topics = 0

    for course in curriculum.courses:
        course_topics: list[TopicInCurriculum] = []
        course_completed = 0
        prev_topic_mastered = True  # Chủ đề đầu tiên luôn được mở; các chủ đề sau phụ thuộc vào chủ đề trước
        prev_topic_code: str | None = None
        prev_topic_name: str | None = None

        for code in course.topic_codes:
            topic_obj = topics_map.get(code)
            lvl = user_topic_levels.get(code)
            is_mastered = lvl is not None and lvl >= 3
            is_in_progress = lvl is not None and lvl > 0 and lvl < 3

            # Logic Tiền đề (Prerequisites) theo chuỗi học phần
            # Node bị khóa nếu chủ đề tiền đề trước đó chưa đạt chuẩn làm chủ (is_mastered)
            is_locked = not prev_topic_mastered
            prereq_codes = [prev_topic_code] if prev_topic_code else []
            prereq_names = [prev_topic_name] if prev_topic_name else []

            if is_mastered:
                course_completed += 1
                total_completed_topics += 1
                prev_topic_mastered = True
            elif is_in_progress:
                # Đang học dở thì node sau sẽ bị khóa
                prev_topic_mastered = False
            else:
                # Chưa học thì node sau cũng bị khóa
                prev_topic_mastered = False

            prev_topic_code = code
            prev_topic_name = topic_obj.name if topic_obj else code

            comp_codes = []
            comp_details = []
            if topic_obj and topic_obj.competencies:
                for tc in topic_obj.competencies:
                    c_code = tc.key.competency_code
                    comp_codes.append(c_code)
                    c_name = competency_names_map.get(c_code, "")
                    comp_details.append({"code": c_code, "name": c_name})

            # Lấy các bài thi lý thuyết, Mini-CEX và CBD liên kết
            t_tests = [TopicActivityItem(**item) for item in topic_tests_map.get(code, [])]
            m_cases = [TopicActivityItem(**item) for item in topic_minicex_map.get(code, [])]
            c_cases = [TopicActivityItem(**item) for item in topic_cbd_map.get(code, [])]

            course_topics.append(
                TopicInCurriculum(
                    code=code,
                    name=topic_obj.name if topic_obj else code,
                    description=topic_obj.description if topic_obj else "",
                    status=topic_obj.status if topic_obj else "DRAFT",
                    competency_codes=comp_codes,
                    competencies=comp_details,
                    current_level=lvl,
                    is_mastered=is_mastered,
                    is_in_progress=is_in_progress,
                    is_locked=is_locked,
                    prerequisite_codes=prereq_codes,
                    prerequisite_names=prereq_names,
                    theory_tests=t_tests,
                    minicex_cases=m_cases,
                    cbd_cases=c_cases,
                )
            )

        c_total = len(course_topics)
        total_curriculum_topics += c_total
        progress_pct = round((course_completed / c_total * 100), 1) if c_total > 0 else 0.0

        courses_resp.append(
            CourseInCurriculum(
                code=course.code,
                name=course.name,
                round=course.round,
                topics=course_topics,
                completed_topics=course_completed,
                total_topics=c_total,
                progress_percentage=progress_pct,
            )
        )

    overall_pct = (
        round((total_completed_topics / total_curriculum_topics * 100), 1)
        if total_curriculum_topics > 0
        else 0.0
    )

    # Xây dựng cấu trúc Cây Năng lực (Competency Tree Hierarchy) theo Khung năng lực thực tế
    competency_tree_node: CompetencyTreeNode | None = None
    target_fw_id = None
    if profile and profile.framework_progress:
        target_fw_id = profile.framework_progress[0].framework_id

    fw_target = await TrainingCompetencyFramework.get(target_fw_id) if target_fw_id else None
    if not fw_target and frameworks_list:
        fw_target = frameworks_list[0]

    if fw_target:
        f_progress = profile.framework_progress[0] if (profile and profile.framework_progress) else None
        domains_tree = []
        for d in fw_target.domain_competencies:
            comp_nodes = []
            for c in d.competencies:
                c_lvl = None
                if f_progress:
                    for ud in f_progress.domain_competencies:
                        for uc in ud.competencies:
                            if uc.competency_code == c.code:
                                c_lvl = uc.level
                                break

                # Tìm các chuyên đề thuộc năng lực này
                matched_topics = [t for t in topics_list if any(tc.key.competency_code == c.code for tc in getattr(t, "competencies", []))]
                topic_nodes = []
                for mt in matched_topics:
                    mt_lvl = user_topic_levels.get(mt.code)
                    t_tests_c = len(topic_tests_map.get(mt.code, []))
                    m_cases_c = len(topic_minicex_map.get(mt.code, []))
                    c_cases_c = len(topic_cbd_map.get(mt.code, []))
                    topic_nodes.append(
                        CompetencyTreeNode(
                            id=mt.code,
                            code=mt.code,
                            name=mt.name,
                            type="topic",
                            level=mt_lvl,
                            theory_tests_count=t_tests_c,
                            minicex_count=m_cases_c,
                            cbd_count=c_cases_c,
                            children=[],
                        )
                    )

                comp_nodes.append(
                    CompetencyTreeNode(
                        id=c.code,
                        code=c.code,
                        name=c.name,
                        type="competency",
                        competency_type=c.type,
                        level=c_lvl,
                        topics_count=len(matched_topics),
                        children=topic_nodes,
                    )
                )

            domains_tree.append(
                CompetencyTreeNode(
                    id=f"{fw_target.code}-{d.code}",
                    code=d.code,
                    name=d.name,
                    type="domain",
                    children=comp_nodes,
                )
            )

        competency_tree_node = CompetencyTreeNode(
            id=str(fw_target.id),
            code=fw_target.code,
            name=fw_target.name,
            type="framework",
            children=domains_tree,
        )

    ai_advice: AICurriculumAdvice | None = None
    if with_ai:
        ai_advice = await generate_ai_curriculum_advice(
            curriculum_name=curriculum.name,
            specialty_code=curriculum.specialty_code,
            courses=courses_resp,
            overall_pct=overall_pct,
        )

    return LongTermCurriculumPathResponse(
        curriculum_id=str(curriculum.id),
        curriculum_code=curriculum.code,
        curriculum_name=curriculum.name,
        specialty_code=curriculum.specialty_code,
        version=curriculum.version,
        total_courses=len(courses_resp),
        total_topics=total_curriculum_topics,
        completed_topics=total_completed_topics,
        overall_progress_percentage=overall_pct,
        courses=courses_resp,
        ai_advice=ai_advice,
        competency_tree=competency_tree_node,
    )


async def generate_ai_curriculum_advice(
    curriculum_name: str,
    specialty_code: str,
    courses: list[CourseInCurriculum],
    overall_pct: float,
) -> AICurriculumAdvice | None:
    try:
        llm = get_llm_client("learning_path")
        courses_summary = []
        weak_topics = []
        for c in courses:
            c_weak = [t.name for t in c.topics if t.is_in_progress or not t.is_mastered]
            if c_weak:
                weak_topics.extend(c_weak[:2])
            courses_summary.append({
                "code": c.code,
                "name": c.name,
                "round": c.round,
                "completed": f"{c.completed_topics}/{c.total_topics}",
                "progress_percentage": f"{c.progress_percentage}%",
                "sample_topics": [t.name for t in c.topics[:4]],
            })

        prompt = f"""Bạn là Cố vấn Đào tạo Y khoa AI (Medical Education Advisor) tại Đại học Y Hà Nội.
Hãy phân tích khung chương trình đào tạo Bác sĩ Nội trú:
- Chương trình: {curriculum_name} (Chuyên khoa: {specialty_code})
- Tiến độ tổng thể hiện tại của học viên: {overall_pct}%
- Chi tiết các học phần:
{courses_summary}

Hãy đóng vai trò chuyên gia đào tạo lâm sàng, đề xuất lộ trình dài hạn cá nhân hóa theo định dạng JSON với các trường:
1. `priority_order`: Danh sách mã (hoặc tên ngắn) các học phần/chuyên đề học viên nên ưu tiên hoàn thành trước (dựa trên tính nền tảng và tiến độ hiện tại).
2. `analysis_summary`: Nhận xét tổng quan mang tính động viên và định hướng học tập lâm sàng (khoảng 2-3 câu).
3. `semester_recommendations`: Danh sách các giai đoạn (ví dụ: Giai đoạn 1 - Kiến thức cơ sở & Kỹ năng thăm khám; Giai đoạn 2 - Bệnh học chuyên sâu & Ca lâm sàng; Giai đoạn 3 - Cấp cứu & Năng lực ra quyết định phức tạp), mỗi mục có 'stage_name', 'target_courses', 'advice'.
4. `weak_areas_highlight`: Danh sách 2-4 mảng kỹ năng/kiến thức trọng tâm cần chú ý rèn luyện liên tục.
"""
        req = LLMRequest(
            messages=[
                LLMMessage(role=MessageRole.SYSTEM, content="Bạn là cố vấn học tập y khoa chuyên nghiệp của ĐH Y Hà Nội."),
                LLMMessage(role=MessageRole.USER, content=prompt),
            ],
            temperature=0.3,
        )
        res = await llm.generate_structured(req, AICurriculumAdvice)
        return res.value
    except Exception:
        return AICurriculumAdvice(
            priority_order=[c.code for c in courses if c.progress_percentage < 100][:3],
            analysis_summary=f"Học viên hiện đã hoàn thành {overall_pct}% khung chương trình. Cần tập trung củng cố các chuyên đề lâm sàng cốt lõi trong học phần hiện tại.",
            semester_recommendations=[
                {
                    "stage_name": "Giai đoạn 1 (Năm 1)",
                    "target_courses": [c.name for c in courses if c.round == 1][:2],
                    "advice": "Tập trung hoàn thiện kỹ năng khám và tiếp cận chẩn đoán cơ bản.",
                },
                {
                    "stage_name": "Giai đoạn 2 (Năm 2 - Năm 3)",
                    "target_courses": [c.name for c in courses if c.round > 1][:2],
                    "advice": "Rèn luyện xử trí ca bệnh lâm sàng phức tạp và cấp cứu chuyên khoa.",
                },
            ],
            weak_areas_highlight=weak_topics[:3] or ["Kỹ năng lâm sàng cơ bản", "Chẩn đoán và điều trị bệnh học"],
        )

