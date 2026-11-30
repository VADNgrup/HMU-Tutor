"""Read the existing RESP test bank into a sanitized, offline CI fixture.

Run manually with --source-env; this script never writes to the source MongoDB.
"""
import argparse
import re
from pathlib import Path

from bson import ObjectId, json_util
from dotenv import dotenv_values
from pymongo import MongoClient

TEST = Path(__file__).resolve().parent
USER_ID = ObjectId("000000000000000000000101")
PROFILE_ID = ObjectId("000000000000000000000102")


def export(source_env, learner_email):
    cfg = dotenv_values(source_env)
    baseline = json_util.loads((TEST / "data/profile-baseline-level3.private.json").read_text(encoding="utf-8"))
    with MongoClient(cfg["DATABASE_URL"], serverSelectionTimeoutMS=7000) as client:
        db = client[cfg["DATABASE_NAME"]]
        user = db.users.find_one({"email": learner_email})
        assert user and str(user["_id"]) == str(baseline["user_id"]), "Baseline must belong to the source learner"
        collections = {}
        queries = {
            "training_competency_frameworks": {"code": "CF-I-v4", "version": 4},
            "training_knowledge_topics": {"code": {"$regex": "^TEST-RESP-"}},
            "theory_questions": {"code": {"$regex": r"^TEST-RESP-Q\d+$"}},
            "theory_tests": {"code": {"$regex": "^TST-RESP-TH-"}},
            "clinical_case_cbd_config": {"code": {"$in": ["TST-RESP-CBD-CO2", "TST-RESP-CBD-AC"]}},
            "clinical_case_minicex_config": {"code": "TST-RESP-MX-COPD"},
        }
        for name, query in queries.items():
            collections[name] = list(db[name].find(query).sort("_id", 1))
            assert collections[name], f"Missing source test data: {name}"
        records = {row["medical_record_id"] for name in ("clinical_case_cbd_config", "clinical_case_minicex_config") for row in collections[name]}
        collections["clinical_medical_records"] = list(db.clinical_medical_records.find({"_id": {"$in": list(records)}}).sort("_id", 1))
        assert len(collections["clinical_medical_records"]) == len(records)
    # Only this anonymous account is exported, without source identity or tokens.
    collections["users"] = [{"_id": USER_ID, "code": "CI-RESP-LEARNER", "email": "resp-ci@example.invalid",
        "full_name": "RESP CI Learner", "google_sub": "ci-resp-learner", "role": "RESIDENT",
        "is_active": True, "specialty_code": "RESP", "created_at": user["created_at"]}]
    old_user, old_profile = str(baseline["user_id"]), str(baseline["_id"])

    def clean(value, key=None):
        if key in {"created_by", "updated_by", "learner_id", "user_id"}:
            return USER_ID
        if key in {"avatar_url", "image_url"}:
            return None
        if isinstance(value, ObjectId):
            return USER_ID if str(value) == old_user else PROFILE_ID if str(value) == old_profile else value
        if isinstance(value, dict):
            return {k: clean(v, k) for k, v in value.items()}
        if isinstance(value, list):
            return [clean(v) for v in value]
        if isinstance(value, str):
            value = value.replace(old_user, str(USER_ID)).replace(old_profile, str(PROFILE_ID))
            return re.sub(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", "resp-ci@example.invalid", value)
        return value

    baseline = clean(baseline)
    baseline["_id"], baseline["user_id"] = PROFILE_ID, USER_ID
    collections["tutor_learning_profiles"] = [baseline]
    collections = clean(collections)
    for record in collections["clinical_medical_records"]:
        patient = record["patient_info"]
        patient["display_name"] = "CI Patient"
        patient["occupation"] = None
        patient["time_admission"] = None
    target = TEST / "data/ci"
    target.mkdir(exist_ok=True)
    (target / "seed.json").write_text(json_util.dumps({"format_version": 1, "collections": collections}, indent=2, ensure_ascii=False), encoding="utf-8")
    # Scenarios read the baseline through the ordinary JSON API.
    def plain(value):
        if isinstance(value, ObjectId): return str(value)
        if isinstance(value, dict): return {k: plain(v) for k, v in value.items()}
        if isinstance(value, list): return [plain(v) for v in value]
        if hasattr(value, "isoformat"): return value.isoformat()
        return value
    import json
    (target / "baseline.json").write_text(json.dumps(plain(baseline), indent=2, ensure_ascii=False), encoding="utf-8")
    print("Exported sanitized RESP seed (source DB was read only):")
    for name, rows in collections.items(): print(f"  {name}: {len(rows)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-env", type=Path, required=True)
    parser.add_argument("--learner-email", required=True)
    args = parser.parse_args()
    export(args.source_env, args.learner_email)
