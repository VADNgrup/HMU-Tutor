from core.objectid import parse_object_id
from models.user import User
from models import LearningProfile, LearningPathStep
from schemas.tutor.learning_profile import LearningProfileResponse, UserInfo
from services.learning.profile_service import get_profiles_by_class_id
from models.theory_test.test import TheoryTest
from models.clinical.case_minicex_config import ClinicalCaseMiniCEXConfig
from models.clinical.case_cbd_config import ClinicalCaseCBDConfig
from models.clinical.assessment_rubric import ClinicalAssessmentRubric
from services.learning.profile_calculator import competency_key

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
                          and graph.topics[topic.topic_code].is_active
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
        ref = {"framework_id": framework.framework_id,
               "framework_version": framework.framework_version,
               "competency_code": competency.competency_code}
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
        match = {"topic_codes": {"$in": topic_codes},
                 "competency_refs": {"$elemMatch": ref}}
        tests = await TheoryTest.find({
            "is_active": True, "questions": {"$elemMatch": match},
        }).sort("code").to_list()
        rubrics = await ClinicalAssessmentRubric.find({
            "is_active": True, "criterias": {"$elemMatch": {
                "competency_refs": {"$elemMatch": ref}, "is_global": False,
            }},
        }).to_list()
        minicex, cbd = [], []
        for rubric in rubrics:
            criterion_codes = [criterion.criterion_code for criterion in rubric.criterias
                               if not criterion.is_global and any(
                                   competency_key(value) == (framework.framework_id, framework.framework_version, competency.competency_code)
                                   for value in criterion.competency_refs)]
            for model, children, target in [(ClinicalCaseMiniCEXConfig, "observations", minicex),
                                            (ClinicalCaseCBDConfig, "questions", cbd)]:
                target.extend(await model.find({
                    "status": "PUBLISHED", "rubric_id": rubric.id, "rubric_version": rubric.version,
                    "topic_codes": {"$in": topic_codes},
                    children: {"$elemMatch": {"criterion_code": {"$in": criterion_codes}}},
                }).sort([("code", 1), ("version", 1)]).to_list())

        def summary(document, kind):
            return {"id": str(document.id), "code": document.code, "title": document.title,
                    "version": document.version, "type": kind}

        paths.append({
            "weak_competency": {**ref, "framework_id": str(framework.framework_id), "level": competency.level},
            "weak_topic": {"topic_code": weak_topic.topic_code, "level": weak_topic.level},
            "topic_codes": topic_codes,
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
