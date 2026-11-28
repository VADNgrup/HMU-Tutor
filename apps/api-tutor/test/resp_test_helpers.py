"""Small shared API/report helpers; all expected levels stay in the scenario files."""
import json
from pathlib import Path

TEST = Path(__file__).resolve().parent
BASELINE = TEST / "data/profile-baseline-level3.private.json"
OUT = TEST / "results"
PROFILE_API = "/api/v1/learning-profiles/me"


async def call(api, method, path, **kwargs):
    response = await api.request(method, path, **kwargs)
    assert response.status_code in (200, 201), f"{method} {path}: {response.status_code} {response.text[:300]}"
    return response.json()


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


async def begin(api, number, topic="TEST-RESP-T5", *, topics=None):
    profile = await call(api, "GET", PROFILE_API)
    before = profile_values(profile, topic, topics=topics)
    assert before == profile_values(json.loads(BASELINE.read_text(encoding="utf-8")), topic, topics=topics), "Restore baseline first"
    report = {"scenario": number, "status": "started", "learner_id": profile["user_id"],
              "topic": topic, "before": before, "session_ids": [], "assessment_ids": []}
    if topics:
        report["topics"] = topics
    return report


def check(number, report, expected, actual):
    comparison = []
    for field, value in expected.items():
        observed = actual[field]
        delta = observed - value if isinstance(observed, (int, float)) and isinstance(value, (int, float)) else None
        passed = abs(delta) <= 1e-4 if isinstance(value, float) and delta is not None else observed == value
        comparison.append(dict(field=field, expected=value, actual=observed, delta=delta, passed=passed))
    passed = all(row["passed"] for row in comparison)
    report.update(status="passed" if passed else "failed", expected=expected, actual=actual, comparison=comparison)
    path = save_report(number, report)
    assert passed, f"Profile differs from expected; see {path}"
