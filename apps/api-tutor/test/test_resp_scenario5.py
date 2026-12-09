import asyncio
import json
from collections import Counter
from datetime import datetime, timezone

from bson import ObjectId, json_util
from beanie.odm.utils.encoder import Encoder
from models import LearningProfile, TrainingCompetencyFramework
from models.tutor.learning_profile import LearningEvidence, LearningPath
from services.learning.profile_calculator import calculate_framework_progress
from services.training.topic_graph_service import TopicGraphService
from test_helpers import TEST, OUT, TEST_USER_EMAIL, call, check, profile_values, save_report

DATA = json.loads((TEST / "data/scenario5.json").read_text(encoding="utf-8"))


def test_copd_learning_path(resp_api):
    asyncio.run(scenario(resp_api))


async def scenario(resp_api):
    async with resp_api() as (api, db):
        # 1. Giữ lại trạng thái hiện tại để khôi phục sau test.
        user = await db.users.find_one({"email": TEST_USER_EMAIL})
        original = await db.tutor_learning_profiles.find_one({"user_id": user["_id"]})
        profile, cfg = LearningProfile.model_validate(original), DATA["input"]
        graph = await TopicGraphService().load()
        framework = await TrainingCompetencyFramework.find_one({"code": cfg["framework_code"], "version": cfg["framework_version"]})
        clinical = await db.clinical_case_minicex_config.find_one({"code": cfg["clinical_code"], "version": cfg["clinical_version"]})
        evidence, seen = [], Counter()

        # 2. Giả lập evidence bằng IRT thật: COPD yếu, các topic khác và skill đã có level.
        def add(code, index, irt, result, **refs):
            evidence.append(
                LearningEvidence(evidence_code=code, assessment_id=ObjectId(f"f5{index:022x}"),
                assessed_at=datetime(2026, 11, 29, tzinfo=timezone.utc), 
                source_type="mcq" if index == 0 else "mini_cex",
                irt=irt, 
                result={**result, "synthetic": True, "scenario": 5}, **refs)
            )

        questions = await db.theory_questions.find({"code": {"$regex": r"^TEST-RESP-Q\d+$"}}).sort([("irt.b", 1), ("code", 1)]).to_list(length=None)
        for q in questions:
            topic = q["topic_competencies"][0]["topic_code"]
            seen[topic] += 1
            add(f"question:{q['_id']}", 
                0, 
                q["irt"], 
                {"correct": seen[topic] <= cfg["mcq_correct"][topic],"question_version": q["version"]}, 
                topic_competencies=q["topic_competencies"]
            )
        for index in range(1, cfg["clinical_repeats"] + 1):
            for observation in clinical["observations"]:
                competency = observation["topic_competencies"][0]["competency_code"]
                add(f"mini_cex:{clinical['_id']}:{observation['code']}", 
                    index, 
                    observation["irt"],
                    {"level": cfg["clinical_levels"][competency.rsplit("-", 1)[1]], "case_version": clinical["version"], "observation_code": observation["code"]}, 
                    topic_competencies=observation["topic_competencies"]
                )
            for competency, irt in clinical["skills"].items():
                add(f"mini_cex:{clinical['_id']}:{competency}", 
                    index, 
                    irt,
                    {"level": cfg["clinical_levels"][competency.rsplit("-", 1)[1]], "case_version": clinical["version"]}, 
                    competency_codes=[competency]
                )

        # 3. Tính profile đầu vào từ evidence, không gán level bằng tay.
        evidence.sort(key=lambda e: (e.assessed_at, e.evidence_code))
        profile.framework_progress = calculate_framework_progress(profile, evidence, graph, [framework])
        profile.path_steps = LearningPath()
        versions = {**original.get("assessment_versions", {}), **{str(e.assessment_id): 1 for e in evidence}}
        fields = ("framework_progress", 
                  "path_steps", 
                  "assessment_versions", 
                  "updated_at"
                )
        seeded = {"framework_progress": Encoder().encode(profile.framework_progress), 
                  "path_steps": profile.path_steps.model_dump(),
                  "assessment_versions": versions, 
                  "updated_at": datetime.now(timezone.utc)
                }
        report = {"scenario": 5, 
                  "status": "started", 
                  "input": cfg, 
                  "evidence_count": len(evidence)
                }
        save_report(5, report)
        (OUT / "profile-before-restore.private.json").write_text(json_util.dumps(original, indent=2), encoding="utf-8")
        saved = await db.tutor_learning_profiles.update_one({"_id": original["_id"], "updated_at": original.get("updated_at")}, {"$set": seeded})
        assert saved.matched_count == 1, "Profile changed before preparing scenario 5"
        try:
            # 4. Gọi API path
            steps = await call(api, "GET", "/api/v1/learning-paths/me")
            reinforcement = [s for s in steps if s["section"] == "reinforcement"]
            content = reinforcement[0]["content"] if reinforcement else {}
            after = LearningProfile.model_validate(await db.tutor_learning_profiles.find_one({"_id": original["_id"]}))
            values = profile_values(after.model_dump(mode="json"))

            # 5. Đối chiếu expected cố định trong JSON; sinh path phải giữ nguyên evidence/theta/SD/level.
            actual = {"levels": {key: values[key] for key in DATA["expected"]["levels"]},
                "reinforcement_count": len(reinforcement), 
                "unassessed_count": sum(s["section"] == "unassessed" for s in steps),
                "competency": content.get("weak_competency", {}).get("competency_code"),
                "topic": content.get("weak_topic", {}).get("topic_code"), 
                "topic_codes": content.get("topic_codes", []),
                "theory_tests": sorted(t["code"] for t in content.get("theory_tests", [])),
                "assessments": sorted([{key: a[key] for key in ("code", "version", "type")} for a in content.get("assessments", [])], key=lambda a: a["code"]),
                "profile_unchanged": after.framework_progress == profile.framework_progress
            }
            check(5, report, DATA["expected"], actual)
        finally:
            # 6. Khôi phục cả khi test fail
            restored = await db.tutor_learning_profiles.update_one({"_id": original["_id"], "assessment_versions": versions},
                {"$set": {key: original.get(key) for key in fields}})
            report["original_profile_restored"] = restored.matched_count == 1
            save_report(5, report)
            assert restored.matched_count == 1, "Profile changed; restore manually from profile-before-restore.private.json"


# .\.venv\Scripts\python.exe -m pytest test/test_resp_scenario5.py --run-resp-scenario5 -q
# Không cần restore baseline trước: test thay profile tạm và tự khôi phục sau test.
