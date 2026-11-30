import argparse
from datetime import datetime, timezone
from pathlib import Path

from bson import ObjectId, json_util
from dotenv import dotenv_values
from pymongo import MongoClient

APP = Path(__file__).resolve().parents[1]
TEST = APP / "test"
BASELINE = TEST / "data/profile-baseline-level3.private.json"
REPORTS = TEST / "results"
FIELDS = ("framework_progress", "path_steps", "assessment_versions")


def evidence(profile):
    return {(str(e["assessment_id"]), e["evidence_code"]): e
            for f in profile["framework_progress"] for d in f["domain_competencies"]
            for c in d["competencies"] for e in c.get("evidence", []) + [
                e for t in c.get("topic_progress", []) for e in t.get("evidence", [])]}


def main(cancel_incomplete=False):
    baseline = json_util.loads(BASELINE.read_text(encoding="utf-8"),
                               json_options=json_util.JSONOptions(tz_aware=True))
    allowed = set()
    for path in REPORTS.glob("scenario[1234]/report.json"):
        report = json_util.loads(path.read_text(encoding="utf-8"))
        allowed.update([report.get("session_id"), *report.get("previous_session_ids", []),
                        *report.get("assessment_ids", [])])
    cfg = dotenv_values(APP / ".env")
    with MongoClient(cfg["DATABASE_URL"], tz_aware=True, serverSelectionTimeoutMS=7000) as client:
        db = client[cfg["DATABASE_NAME"]]
        user = db.users.find_one({"email": "dangng235711@gmail.com"})
        assert user and user["_id"] == baseline["user_id"] and user["specialty_code"] == "RESP"
        if cancel_incomplete:
            # CI cleanup: only cancel sessions recorded by these test reports.
            identifiers = [ObjectId(value) for value in allowed if value and ObjectId.is_valid(value)]
            now = datetime.now(timezone.utc)
            for collection, owner, statuses in (
                (db.theory_test_sessions, "user_id", ["IN_PROGRESS"]),
                (db.theory_test_adaptive_session, "user_id", ["IN_PROGRESS"]),
                (db.clinical_assessment_sessions, "learner_id", ["DRAFT", "IN_PROGRESS", "PAUSED"]),
            ):
                result = collection.update_many(
                    {"_id": {"$in": identifiers}, owner: user["_id"], "status": {"$in": statuses}},
                    {"$set": {"status": "CANCELLED", "updated_at": now}, "$inc": {"version": 1}},
                )
                if result.modified_count:
                    print(f"Cancelled {result.modified_count} unfinished test session(s).")
        profiles = db.tutor_learning_profiles
        current = profiles.find_one({"_id": baseline["_id"], "user_id": user["_id"]})
        assert current and current["specialty_code"] == baseline["specialty_code"] == "RESP"
        for collection in (db.theory_test_sessions, db.theory_test_adaptive_session):
            assert not collection.find_one({"user_id": user["_id"], "status": "IN_PROGRESS"}), "Active exam; use --cancel-incomplete for recorded test sessions"
        assert not db.clinical_assessment_sessions.find_one({"learner_id": user["_id"],
            "status": {"$in": ["DRAFT", "IN_PROGRESS", "PAUSED"]}}), "Active clinical exam; use --cancel-incomplete for recorded test sessions"
        values = {key: baseline[key] for key in FIELDS}
        # Keep consumed assessment versions so a late sync cannot re-add removed test evidence.
        values["assessment_versions"] = {**current.get("assessment_versions", {}), **baseline["assessment_versions"]}
        if all(current.get(k) == values[k] for k in FIELDS):
            print("Already at baseline; no changes.")
            return
        old, new = evidence(baseline), evidence(current)
        assert len(old) == 60 and all(new.get(k) == v for k, v in old.items()), "Baseline evidence changed"
        extras = set(new) - set(old)
        assert {k[0] for k in extras} <= allowed, "Unexpected assessment; refusing restore"
        for sid in {k[0] for k in extras}:
            session = db.theory_test_sessions.find_one({"_id": ObjectId(sid), "user_id": user["_id"]})
            if session:
                assert db.theory_tests.find_one({"_id": session["test_id"], "code": "TST-RESP-TH-COPD"})
            elif session := db.theory_test_adaptive_session.find_one({"_id": ObjectId(sid), "user_id": user["_id"]}):
                assert session and session["adaptive"]["topic_codes"] in (
                    ["TEST-RESP-T5"], ["TEST-RESP-T2", "TEST-RESP-T3", "TEST-RESP-T5"])
            else:
                result = db.clinical_assessment_results.find_one({"_id": ObjectId(sid), "learner_id": user["_id"]})
                assert result and result.get("learning_profile_updated_at")
                if result["assessment_type"] == "CBD":
                    ref = result["case_cbd_config_ref"]
                    assert db.clinical_case_cbd_config.find_one({"_id": ref["config_id"], "version": ref["version"],
                                                               "code": "TST-RESP-CBD-CO2"})
                else:
                    assert result["assessment_type"] == "MINI_CEX"
                    ref = result["case_minicex_config_ref"]
                    assert db.clinical_case_minicex_config.find_one({"_id": ref["config_id"], "version": ref["version"],
                                                                   "code": "TST-RESP-MX-COPD"})
                session = db.clinical_assessment_sessions.find_one({"_id": result["session_id"],
                    "learner_id": user["_id"], "status": "COMPLETED"})
                assert session, "Clinical session is not completed"
                values["assessment_versions"][sid] = max(values["assessment_versions"].get(sid, 0), result["version"] + 1)
                continue
            assert session.get("learning_profile_updated_at"), "Session still pending sync"
            values["assessment_versions"][sid] = max(values["assessment_versions"].get(sid, 0), session["version"] + 1)
        now = datetime.now(timezone.utc)
        backup = REPORTS / "profile-before-restore.private.json"
        backup.write_text(json_util.dumps(current, indent=2), encoding="utf-8")
        result = profiles.update_one({"_id": current["_id"], **{k: current[k] for k in FIELDS}},
            {"$set": {**values, "updated_at": now}})
        assert result.matched_count == 1, "Profile changed concurrently; no restore applied"
        restored = profiles.find_one({"_id": current["_id"]})
        assert all(restored[k] == values[k] for k in FIELDS)
        print("Restored: 60 evidence; MK1=3, MK2=3; COPD unassessed; baseline path restored.")
        print(f"Backup: {backup}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Restore the RESP test learner to baseline.")
    parser.add_argument("--cancel-incomplete", action="store_true", help="Cancel unfinished sessions from test reports before restoring.")
    main(cancel_incomplete=parser.parse_args().cancel_incomplete)
