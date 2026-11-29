import asyncio
import json

from core.config import settings
from test_helpers import BASELINE, PROFILE_API, TEST, begin, call, check, clinical_action, profile_values, save_report
from restore_resp_baseline import evidence

INPUT = json.loads((TEST / "data/scenario4.json").read_text(encoding="utf-8"))


def test_minicex_with_llm(resp_api):
    asyncio.run(scenario(resp_api))


async def scenario(resp_api):
    report = {}
    async with resp_api() as (api, db):
        try:
            # 1. Đọc input và expected cố định trước khi thi; kiểm tra baseline.
            data = INPUT
            expected = data["expected"]
            report = await begin(api, 4, topic=data["topic"], topics=[data["topic"]])
            report.update(input=data, expected=expected)
            fields = [f"{node}.{field}" for node in data["compare"]["nodes"] for field in data["compare"]["fields"]]
            report["before"] = {key: report["before"][key] for key in fields}
            baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
            framework = await db.training_competency_frameworks.find_one({"code": data["framework_code"], "version": data["framework_version"]})
            config = await db.clinical_case_minicex_config.find_one({"code": data["config_code"], "version": data["config_version"], "status": "PUBLISHED"})
            assert config and [o["code"] for o in config["observations"]] == data["observation_codes"]
            assert len(config["observations"]) == data["expected"]["observations"]

            # 2. Tạo đúng một phiên MiniCEX và lưu ID ngay.
            session = await call(api, "POST", "/api/v1/clinical-assessment-sessions", json={
                "assessment_type": "MINI_CEX", "learner_id": report["learner_id"],
                "case_minicex_config_id": str(config["_id"])})
            sid = session["id"]
            path = f"/api/v1/clinical-assessment-sessions/{sid}"
            report.update(session_id=sid, session_ids=[sid], input=data, encounter_completed=0,
                          llm_model=settings.LLM_MODEL, policy=framework["irt"], config_version=config["version"])
            save_report(4, report)

            # 3. Phiên tiếp xúc theo thứ tự JSON.
            await clinical_action(api, sid, "mini-cex/start")
            for step in data["encounter"]:
                await clinical_action(api, sid, "mini-cex/" + step["action"], **step["data"])
                report["encounter_completed"] += 1
                save_report(4, report)
            report["interactions"] = (await call(api, "GET", path + "/interactions", params={"limit": 100}))["items"]

            # 4. Kết thúc tiếp xúc, trình bày ca; LLM chấm 4 observation và 2 skill thật.
            await clinical_action(api, sid, "mini-cex/finish-encounter")
            await clinical_action(api, sid, "mini-cex/case-presentation", content=data["presentation"])
            result = await call(api, "GET", path + "/result")
            report["assessment_ids"] = [result["id"]]
            save_report(4, report)

            # 5. Nộp tự đánh giá, sinh feedback rồi đọc điểm LLM
            session = await call(api, "GET", path)
            await call(api, "POST", path + "/mini-cex/self-assessment", json={
                **data["self_assessment"], "expected_version": result["version"], "session_expected_version": session["version"]})
            await clinical_action(api, sid, "mini-cex/generate-feedback")
            scores = (await call(api, "GET", path + "/result"))["competency_scores"]
            report["llm_scores"] = scores

            # 6. Lưu điểm chấm thực tế để đối chiếu riêng
            grading = sorted([{key: s[key] for key in ("code", "status", "level")} for s in scores], key=lambda s: s["code"])
            save_report(4, report)

            # 7. Chấp nhận action plan để hoàn tất và cập nhật profile qua luồng production.
            session = await clinical_action(api, sid, "mini-cex/action-plan", accepted=True)
            assert session["status"] == "COMPLETED"
            after = await call(api, "GET", PROFILE_API)

            # 8. Observation/evidence phải khớp; theta/SD/level theo giá trị/khoảng trong JSON.
            values = profile_values(after, topics=[data["topic"]])
            actual = {"observations": len({s["observation_code"] for s in scores if s["observation_code"]}),
                      "new_evidence": len(evidence(after)) - len(evidence(baseline)),
                      "grading": grading,
                      **{key: values[key] for key in fields}}
            check(4, report, expected, actual, tolerance=data["compare"]["tolerance"])
        except Exception as error:
            if report:
                report.update(status="failed", error=str(error))
                save_report(4, report)
            raise


# .\.venv\Scripts\python.exe test/restore_resp_baseline.py
# .\.venv\Scripts\python.exe -m pytest test/test_resp_scenario4.py --run-resp-scenario4 -q -s
