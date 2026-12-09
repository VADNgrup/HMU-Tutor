import asyncio
from collections import Counter

from bson import ObjectId
from test_helpers import PROFILE_API, begin, call, check, profile_values, save_report

TOPICS = ["TEST-RESP-T2", "TEST-RESP-T3", "TEST-RESP-T5"]
PATHS = {"T2": "M-M-H-H-H", "T3": "M-M-H-M-M", "T5": "M-E-E-M-M"}
ANSWERS = {"T2": [True, True, True, True, True],
           "T3": [True, True, False, True, True],
           "T5": [False, True, True, True, True]}
METRICS = {"MK1": (4, 1.202199, 0.440638), "MK2": (3, 1.090277, 0.502760),
           "MK1.T2": (4, 1.239436, 0.385534), "MK2.T2": (4, 1.297364, 0.414198),
           "MK1.T3": (3, 0.668051, 0.370770), "MK2.T3": (3, 0.647527, 0.392639),
           "MK1.T5": (3, 0.947277, 0.560230), "MK2.T5": (3, 0.985695, 0.648507)}

def test_adaptive_three_topics(resp_api):
    asyncio.run(scenario(resp_api))

async def scenario(resp_api):
    async with resp_api() as (api, db):
        report = await begin(api, 2, topics=TOPICS)
        report["before"] = {f"{node}.{field}": report["before"][f"{node}.{field}"]
                            for node in METRICS for field in ("level", "theta", "sd")}
        expected = {"questions": 15}
        for topic, path in PATHS.items():
            expected.update({f"{topic}.questions": 5, f"{topic}.path": path})
        for node, (level, theta, sd) in METRICS.items():
            expected[f"{node}.level"] = level
            for field, value in (("theta", theta), ("sd", sd)):
                expected[f"{node}.{field}_change"] = value - report["before"][f"{node}.{field}"]
        request = {"topic_codes": TOPICS, "max_questions": 15, "replace_active": False}
        session = await call(api, "POST", "/api/v1/adaptive-mcq/sessions", json=request)
        sid = session["id"]
        report.update(session_id=sid, session_ids=[sid], assessment_ids=[sid], input=request, answers=[],
                      difficulty_paths=PATHS, answer_policy=ANSWERS)
        save_report(2, report)
        seen = Counter()
        for _ in range(15):
            item = session["items"][-1]
            topic, difficulty = item["selection_topic_code"].rsplit("-", 1)[1], item["difficulty"]
            correct = ANSWERS[topic][seen[topic]]
            question = await db.theory_questions.find_one({"_id": ObjectId(item["question_id"])})
            content = question["content"]["mcq_content"]
            answer = content["correct_key"] if correct else next(o["key"] for o in content["options"] if o["key"] != content["correct_key"])
            seen[topic] += 1
            report["answers"].append(dict(question_id=item["question_id"], topic=topic, difficulty=difficulty, selected=answer, intended_correct=correct))
            session = await call(api, "POST", f"/api/v1/adaptive-mcq/sessions/{sid}/answers", json={
                "expected_version": session["version"], "item_id": item["item_id"], "mcq_selected": answer})
            save_report(2, report)
        after = profile_values(await call(api, "GET", PROFILE_API), topics=TOPICS)
        actual = {"questions": len(session["items"])}
        for topic in PATHS:
            items = [i for i in session["items"] if i["selection_topic_code"] == f"TEST-RESP-{topic}"]
            actual.update({f"{topic}.questions": len(items),
                           f"{topic}.path": "-".join(i["difficulty"][0] for i in items)})
        for node in METRICS:
            actual[f"{node}.level"] = after[f"{node}.level"]
            for field in ("theta", "sd"):
                actual[f"{node}.{field}_change"] = after[f"{node}.{field}"] - report["before"][f"{node}.{field}"]
        check(2, report, expected, actual)


# .\.venv\Scripts\python.exe test/restore_resp_baseline.py
# .\.venv\Scripts\python.exe -m pytest test/test_resp_scenario2.py --run-resp-scenario2 -q

