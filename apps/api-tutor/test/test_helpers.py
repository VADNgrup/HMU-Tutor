import asyncio
import os
import json
from math import isclose
from pathlib import Path
from uuid import uuid4

TEST = Path(__file__).resolve().parent
CI_MODE = os.environ.get("HMU_TEST_MODE") == "ci"
TEST_USER_EMAIL = "resp-ci@example.invalid" if CI_MODE else "dangng235711@gmail.com"
BASELINE = TEST / ("data/ci/baseline.json" if CI_MODE else "data/profile-baseline-level3.private.json")
OUT = TEST / "results" / "ci" if CI_MODE else TEST / "results"
PROFILE_API = "/api/v1/learning-profiles/me"


async def call(api, method, path, **kwargs):
    response = await api.request(method, path, **kwargs)
    assert response.status_code in (200, 201, 202), f"{method} {path}: {response.status_code} {response.text[:300]}"
    return response.json()


async def clinical_action(api, session_id, action, **data):
    """Gửi action với version hiện tại, chờ xử lý xong rồi đọc lại session."""
    path = f"/api/v1/clinical-assessment-sessions/{session_id}"
    session = await call(api, "GET", path)
    print(f"Clinical: {action}", flush=True)
    result = await call(api, "POST", f"{path}/{action}", json={
        "expected_version": session["version"],
        "client_request_id": uuid4().hex, **data
    })
    if "execution_id" in result:
        async with asyncio.timeout(30 if CI_MODE else 3000):
            while result["status"] in ("PENDING", "RUNNING"):
                await asyncio.sleep(0.01 if CI_MODE else 1)
                result = await call(api, "GET", f"/api/v1/executions/{result['execution_id']}")
        assert result["status"] == "SUCCEEDED", f"{action}: {result}"
    return await call(api, "GET", path)


def profile_values(profile, topic="TEST-RESP-T5", *, topics=None):
    selected = [(code, code.rsplit("-", 1)[1]) for code in topics] if topics else [
        (topic, "COPD")]
    values = {}
    for fw in profile["framework_progress"]:
        if fw["model_version"] != "CF-I-v4-test4":
            continue
        for domain in fw["domain_competencies"]:
            for c in domain["competencies"]:
                name = c["competency_code"].rsplit("-", 1)[1]
                values[f"{name}.level"] = c["level"]
                values.update({f"{name}.{key}": c["estimate"][key] for key in ("theta", "sd")})
                if name in ("MK1", "MK2"):
                    for code, label in selected:
                        t = next(t for t in c["topic_progress"] if t["topic_code"] == code)
                        values.update({f"{name}.{label}.level": t["level"],
                                       f"{name}.{label}.status": t["estimate"]["status"],
                                       f"{name}.{label}.count": t["estimate"]["evidence_count"]})
                        if topics:
                            values.update({f"{name}.{label}.{key}": t["estimate"][key] for key in ("theta", "sd")})
    return values


def save_report(number, report):
    path = OUT / f"scenario{number}/report.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return path


def assert_baseline(actual, expected):
    assert actual.keys() == expected.keys(), "Baseline fields changed; restore baseline first"
    mismatches = {}
    for key, value in expected.items():
        observed = actual[key]
        if key.endswith((".theta", ".sd")) and isinstance(value, float):
            matches = isinstance(observed, float) and isclose(observed, value, rel_tol=0, abs_tol=1e-10)
        else:
            matches = observed == value
        if not matches:
            mismatches[key] = {"expected": value, "actual": observed}
    assert not mismatches, f"Restore baseline first: {mismatches}"


async def begin(api, number, topic="TEST-RESP-T5", *, topics=None):
    profile = await call(api, "GET", PROFILE_API)
    before = profile_values(profile, topic, topics=topics)
    assert_baseline(before, profile_values(json.loads(BASELINE.read_text(encoding="utf-8")), topic, topics=topics))
    report = {"scenario": number, "status": "started", "learner_id": profile["user_id"],
              "topic": topic, "before": before, "session_ids": [], "assessment_ids": []}
    if topics:
        report["topics"] = topics
    return report


def check(number, report, expected, actual, *, tolerance=1e-4):
    def matches(value, observed):
        if isinstance(value, dict):
            if set(value) == {"min", "max"}:
                return isinstance(observed, (int, float)) and value["min"] <= observed <= value["max"]
            return isinstance(observed, dict) and value.keys() == observed.keys() and all(
                matches(v, observed[k]) for k, v in value.items())
        if isinstance(value, list):
            return isinstance(observed, list) and len(value) == len(observed) and all(
                matches(v, o) for v, o in zip(value, observed))
        if isinstance(value, float) and isinstance(observed, (int, float)):
            return abs(observed - value) <= tolerance
        return observed == value

    comparison = []
    for field, value in expected.items():
        observed = actual[field]
        delta = observed - value if isinstance(observed, (int, float)) and isinstance(value, (int, float)) else None
        if isinstance(value, dict) and set(value) == {"min", "max"} and isinstance(observed, (int, float)):
            # delta = 0 trong khoảng; âm nếu dưới min, dương nếu trên max.
            delta = observed - min(max(observed, value["min"]), value["max"])
        passed = matches(value, observed)
        comparison.append(dict(field=field, expected=value, actual=observed, delta=delta, passed=passed))
        if number in (3, 4) and field in report["before"]:
            before = report["before"][field]
            comparison[-1].update(before=before, change=observed - before
                if isinstance(observed, (int, float)) and isinstance(before, (int, float)) else None)
    passed = all(row["passed"] for row in comparison)
    report.update(status="passed" if passed else "failed", expected=expected, actual=actual, comparison=comparison)
    path = save_report(number, report)
    failed = [row["field"] for row in comparison if not row["passed"]]
    assert passed, f"Expected mismatch: {', '.join(failed)}; see {path}"
