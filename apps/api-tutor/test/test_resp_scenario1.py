import asyncio

from test_helpers import PROFILE_API, begin, call, check, profile_values, save_report

EXPECTED = {"score": 16, "MK1.level": 4, "MK1.theta": 1.166512, "MK1.sd": 0.423947,
            "MK1.COPD.level": 4, "MK2.level": 3, "MK2.theta": 1.045221,
            "MK2.sd": 0.477790, "MK2.COPD.level": 3, "PC1.level": None, "PC2.level": None}


def test_copd_theory(resp_api):
    asyncio.run(scenario(resp_api))


async def scenario(resp_api):
    async with resp_api() as (api, db):
        report = await begin(api, 1)
        test = await db.theory_tests.find_one({"code": "TST-RESP-TH-COPD"})
        ordered = sorted(test["questions"], key=lambda q: q["irt"]["b"])
        correct_ids = {str(q["question_id"]) for q in ordered[:16]}
        keys = {str(q["question_id"]): q["question_snapshot"]["mcq_content"] for q in ordered}
        session = await call(api, "POST", f"/api/v1/theory-tests/{test['_id']}/sessions")
        sid = session["id"]
        report.update(session_id=sid, session_ids=[sid], assessment_ids=[sid])
        save_report(1, report)
        answers = []
        for item in session["items"]:
            content = keys[item["question_id"]]
            key = content["correct_key"]
            selected = key if item["question_id"] in correct_ids else next(o["key"] for o in content["options"] if o["key"] != key)
            answers.append({"item_id": item["item_id"], "user_answer": {"mcq_selected": selected}})
        path = f"/api/v1/theory-test-sessions/{sid}"
        saved = await call(api, "PATCH", path + "/answers", json={"expected_version": session["version"], "answers": answers})
        result = await call(api, "POST", path + "/submit", json={"expected_version": saved["version"], "answers": []})
        actual = {"score": result["mcq_score"], **profile_values(await call(api, "GET", PROFILE_API))}
        check(1, report, EXPECTED, actual)


# .\.venv\Scripts\python.exe test/restore_resp_baseline.py
# .\.venv\Scripts\python.exe -m pytest test/test_resp_scenario1.py --run-resp-scenario1 -q

