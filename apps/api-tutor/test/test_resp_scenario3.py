import asyncio
import json

from core.config import settings
from test_helpers import BASELINE, PROFILE_API, TEST, begin, call, check, clinical_action, profile_values, save_report
from restore_resp_baseline import evidence

INPUT = json.loads((TEST / "data/scenario3.json").read_text(encoding="utf-8"))


def test_cbd_with_llm(resp_api):
    asyncio.run(scenario(resp_api))


async def scenario(resp_api):
    report = {}
    async with resp_api() as (api, db):
        try:
            # 1. Đọc input và expected cố định trước khi thi; kiểm tra baseline.
            data = INPUT
            expected = data["expected"]
            report = await begin(api, 3, topic=data["topic"], topics=[data["topic"]])
            report.update(input=data, expected=expected)
            fields = [f"{node}.{field}" for node in data["compare"]["nodes"] for field in data["compare"]["fields"]]
            report["before"] = {key: report["before"][key] for key in fields}
            baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
            framework = await db.training_competency_frameworks.find_one({"code": data["framework_code"], "version": data["framework_version"]})
            config = await db.clinical_case_cbd_config.find_one({"code": data["config_code"], "version": data["config_version"], "status": "PUBLISHED"})
            assert config and config["mode"] == "basic"
            assert len(config["questions"]) == len(data["answers"]) == data["expected"]["questions"]
            assert [q["code"] for q in config["questions"]] == [a["question_code"] for a in data["answers"]]

            # 2. Tạo đúng một phiên CBD và lưu ID ngay.
            session = await call(api, "POST", "/api/v1/clinical-assessment-sessions", json={
                "assessment_type": "CBD", "learner_id": report["learner_id"], "case_cbd_config_id": str(config["_id"])})
            sid = session["id"]
            path = f"/api/v1/clinical-assessment-sessions/{sid}"
            report.update(session_id=sid, session_ids=[sid], input=data, questions=[],
                          llm_model=settings.LLM_MODEL, policy=framework["irt"], config_version=config["version"])
            save_report(3, report)

            # 3. Bắt đầu; đọc từng câu qua API và trả lời bằng nội dung cố định trong JSON.
            await clinical_action(api, sid, "cbd/start")
            for answer in data["answers"]:
                question = (await call(api, "GET", path + "/cbd/case"))["question"]
                assert question["code"] == answer["question_code"]
                report["questions"].append(question)
                save_report(3, report)
                await clinical_action(api, sid, "cbd/answer", question_code=answer["question_code"], content=answer["answer"])

            # 4. Nộp tự đánh giá; SA và LLM chấm thật
            result = await call(api, "GET", path + "/result")
            report["assessment_ids"] = [result["id"]]
            session = await call(api, "GET", path)
            await call(api, "POST", path + "/cbd/self-assessment", json={
                **data["self_assessment"], "expected_version": result["version"], "session_expected_version": session["version"]})
            save_report(3, report)

            # 5. Sinh feedback, đọc điểm LLM.
            await clinical_action(api, sid, "cbd/generate-feedback")
            scores = (await call(api, "GET", path + "/result"))["competency_scores"]
            report["llm_scores"] = scores

            # 6. Lưu điểm chấm thực tế để đối chiếu riêng; không thay đổi expected theo LLM.
            grading = sorted([{key: s[key] for key in ("code", "status", "level")} for s in scores], key=lambda s: s["code"])
            save_report(3, report)

            # 7. Chấp nhận action plan để hoàn tất bài thi và cập nhật profile qua luồng thật.
            session = await clinical_action(api, sid, "cbd/action-plan", accepted=True)
            assert session["status"] == "COMPLETED"
            after = await call(api, "GET", PROFILE_API)

            # 8. Đối chiếu theo giá trị/khoảng đã chốt trong JSON, ghi một report duy nhất.
            values = profile_values(after, topics=[data["topic"]])
            actual = {"questions": len(report["questions"]),
                      "difficulty_path": [q["difficulty_level"] for q in report["questions"]],
                      "new_evidence": len(evidence(after)) - len(evidence(baseline)),
                      "grading": grading,
                      **{key: values[key] for key in fields}}
            check(3, report, expected, actual, tolerance=data["compare"]["tolerance"])
        except Exception as error:
            if report:
                report.update(status="failed", error=str(error))
                save_report(3, report)
            raise


# .\.venv\Scripts\python.exe test/restore_resp_baseline.py
# .\.venv\Scripts\python.exe -m pytest test/test_resp_scenario3.py --run-resp-scenario3 -q -s
