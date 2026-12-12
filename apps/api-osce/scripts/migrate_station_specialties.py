"""Remove OSCE banks, preserving station IDs and historical documents.

Run with the API stopped. dry-run/verify never write to MongoDB. The plan file
is a BSON-aware local backup; keep it private. apply/rollback require its exact
SHA256 and database name. No Beanie initialization (or implicit index writes).
"""
import argparse
import copy
import hashlib
import json
import os
from pathlib import Path
import sys

from bson import json_util
from pymongo import IndexModel, MongoClient

SOURCES = tuple(f"OSCE_{kind}_stations" for kind in ("theory", "interview", "video_checkpoint", "clinical_3d"))
BANKS = "OSCE_station_bank"
EXAMS = "OSCE_exams"
PROTECTED = ("OSCE_sessions", "OSCE_station_attempts", "OSCE_results", "OSCE_messages",
             "OSCE_patient_profile", "OSCE_rubrics", "OSCE_media_assets", "specialties")
INDEX_KEY = [("specialty_code", 1), ("status", 1), ("updated_at", -1), ("_id", -1)]
INDEX_NAME = "specialty_code_1_status_1_updated_at_-1__id_-1"


def digest(value):
    raw = json_util.dumps(value, json_options=json_util.CANONICAL_JSON_OPTIONS, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def read_rows(db, name):
    return list(db[name].find({}).sort("_id", 1))


def protected_state(db):
    return {name: digest(read_rows(db, name)) for name in PROTECTED}


def assert_idle(db):
    if db["OSCE_sessions"].count_documents({"$or": [
        {"status": {"$in": ["IN_PROGRESS", "FINALIZING"]}}, {"initialization_state": "PREPARING"},
    ]}):
        raise ValueError("Có phiên đang chuẩn bị/đang thi. Dừng API và hoàn tất phiên trước khi chuyển đổi.")


def normalized_exam(row):
    after = copy.deepcopy(row)
    for version in ("draft", "published"):
        definition = after.get(version)
        if not definition:
            continue
        for position in definition.get("positions", []):
            if position.get("selection_mode", "FIXED") != "FIXED":
                raise ValueError("Đề còn vị trí ngẫu nhiên: cần chọn trạm cụ thể trước khi chuyển đổi.")
            position.pop("selection_mode", None)
            position.pop("bank_ids", None)
    return after


def build_plan(db, target, mapping=None):
    assert_idle(db)
    mapping = mapping or {}
    specialties = {row["code"]: row for row in db["specialties"].find({})}
    banks = read_rows(db, BANKS)
    bank_by_id = {str(row["_id"]): row for row in banks}
    issues, changes, inventory, used = [], [], [], set()
    for name in SOURCES:
        for before in read_rows(db, name):
            key = f"{name}:{before['_id']}"
            direct = before.get("specialty_code")
            bank = bank_by_id.get(str(before.get("station_bank_id")), {})
            inherited = bank.get("specialty_code")
            explicit = mapping.get(key)
            if key in mapping:
                used.add(key)
            code = explicit if key in mapping else direct or inherited
            history_only = key in mapping and explicit is None and before.get("status") == "DELETED"
            if history_only:
                code = None
            problem = None
            if not history_only and (not isinstance(code, str) or code not in specialties):
                problem = "Chưa có mã chuyên ngành hợp lệ; cần ánh xạ rõ ràng."
            elif not history_only and key not in mapping and direct and inherited and direct != inherited:
                problem = "Mã chuyên ngành của trạm khác mã của kho; cần xác nhận."
            item = {"key": key, "title": before.get("title", ""), "status": before.get("status"),
                    "bank_title": bank.get("title"), "specialty_code": code, "issue": problem}
            inventory.append(item)
            if problem:
                issues.append(item)
                continue
            after = copy.deepcopy(before)
            after["specialty_code"] = code
            after.pop("station_bank_id", None)
            if name == "OSCE_clinical_3d_stations" and not history_only:
                after["specialty"] = specialties[code]["name"]
            changes.append({"collection": name, "before": before, "after": after})
    if set(mapping) - used:
        raise ValueError("Tệp ánh xạ chứa trạm không tồn tại: " + ", ".join(sorted(set(mapping) - used)))
    exams = read_rows(db, EXAMS)
    for before in exams:
        if before.get("status") == "DELETED":
            continue  # Historical definitions stay byte-for-byte equivalent.
        try:
            after = normalized_exam(before)
        except ValueError as error:
            issues.append({"key": f"{EXAMS}:{before['_id']}", "title": before.get("draft", {}).get("title"), "issue": str(error)})
            continue
        changes.append({"collection": EXAMS, "before": before, "after": after})
    existing = db.list_collection_names()
    indexes = {name: list(db[name].list_indexes()) if name in existing else [] for name in (*SOURCES, BANKS)}
    return {"version": 1, "target": target, "database": db.name, "issues": issues,
            "inventory": inventory, "changes": changes, "banks": banks,
            "bank_collection_existed": BANKS in existing, "indexes": indexes,
            "protected": protected_state(db), "exam_ids": [row["_id"] for row in exams],
            "unchanged_exams": [row for row in exams if row.get("status") == "DELETED"]}


def current_matches(db, name, expected):
    current = db[name].find_one({"_id": expected["_id"]})
    return digest(current) == digest(expected)


def classification_updates(before, after, fields):
    # Missing and explicit BSON null are different document states. Both must
    # round-trip exactly, including when a legacy reference was already null.
    updates = {
        "$set": {key: after[key] for key in fields if key in after and (key not in before or before[key] != after[key])},
        "$unset": {key: "" for key in fields if key in before and key not in after},
    }
    return {key: value for key, value in updates.items() if value}


def assert_scope_unchanged(db, plan):
    if protected_state(db) != plan["protected"]:
        raise ValueError("Dữ liệu lịch sử/phụ thuộc đã thay đổi. Dừng, kiểm tra và lập kế hoạch mới.")
    for name in SOURCES:
        expected = sorted(str(change["before"]["_id"]) for change in plan["changes"] if change["collection"] == name)
        actual = sorted(str(row["_id"]) for row in db[name].find({}, {"_id": 1}))
        if actual != expected:
            raise ValueError(f"Danh sách trạm đã thay đổi: {name}")
    actual_exams = sorted(str(row["_id"]) for row in db[EXAMS].find({}, {"_id": 1}))
    if actual_exams != sorted(str(value) for value in plan["exam_ids"]):
        raise ValueError("Danh sách đề đã thay đổi.")
    for row in plan["unchanged_exams"]:
        if not current_matches(db, EXAMS, row):
            raise ValueError("Đề lịch sử đã thay đổi.")


def check_documents(db, plan, allow_before=False):
    assert_idle(db)
    assert_scope_unchanged(db, plan)
    for change in plan["changes"]:
        if current_matches(db, change["collection"], change["after"]):
            continue
        if allow_before and current_matches(db, change["collection"], change["before"]):
            continue
        raise ValueError(f"Nội dung đã đổi, không ghi đè: {change['collection']}:{change['before']['_id']}")


def apply_plan(db, plan):
    if plan["issues"]:
        raise ValueError("Kế hoạch còn trạm/đề chưa được xử lý; không thể apply.")
    check_documents(db, plan, allow_before=True)
    banks = read_rows(db, BANKS)
    if banks and digest(banks) != digest(plan["banks"]):
        raise ValueError("Kho đã thay đổi; không được xóa.")
    if not banks and plan["banks"]:
        # Resuming after collection drop is safe only if every source is migrated.
        check_documents(db, plan)
    for change in plan["changes"]:
        name, before, after = change["collection"], change["before"], change["after"]
        if digest(before) == digest(after) or current_matches(db, name, after):
            continue
        if not current_matches(db, name, before):
            raise ValueError("Nguồn vừa thay đổi; đã dừng chuyển đổi.")
        # Only classification fields are changed. Never replace clinical content.
        fields = ("draft", "published") if name == EXAMS else ("specialty_code", "station_bank_id", "specialty")
        updates = classification_updates(before, after, fields)
        result = db[name].update_one(before, updates)
        if result.matched_count != 1:
            raise ValueError("Nguồn vừa thay đổi; đã dừng chuyển đổi.")
    check_documents(db, plan)
    for name in SOURCES:
        db[name].create_index(INDEX_KEY, name=INDEX_NAME)
        for index in list(db[name].list_indexes()):
            if "station_bank_id" in index["key"]:
                db[name].drop_index(index["name"])
    # Recheck bank contents immediately before the final destructive step.
    if digest(read_rows(db, BANKS)) != digest(banks):
        raise ValueError("Kho vừa thay đổi; giữ nguyên collection kho.")
    if BANKS in db.list_collection_names():
        db.drop_collection(BANKS)
    verify_plan(db, plan)


def verify_plan(db, plan):
    check_documents(db, plan)
    if BANKS in db.list_collection_names():
        raise ValueError("Collection kho vẫn còn.")
    for name in SOURCES:
        indexes = list(db[name].list_indexes())
        if any("station_bank_id" in index["key"] for index in indexes):
            raise ValueError("Còn index theo kho.")
        if not any(list(index["key"].items()) == INDEX_KEY for index in indexes):
            raise ValueError("Thiếu index chuyên ngành.")


def restore_indexes(db, plan, name):
    desired = {index["name"]: index for index in plan["indexes"][name]}
    for index in list(db[name].list_indexes()):
        if index["name"] == INDEX_NAME and INDEX_NAME not in desired:
            db[name].drop_index(INDEX_NAME)
    for index in desired.values():
        if index["name"] == "_id_":
            continue
        options = {key: value for key, value in index.items() if key not in ("key", "v", "ns")}
        db[name].create_indexes([IndexModel(list(index["key"].items()), **options)])


def rollback_plan(db, plan):
    check_documents(db, plan, allow_before=True)
    current_banks = read_rows(db, BANKS)
    expected_banks = {str(row["_id"]): row for row in plan["banks"]}
    if any(str(row["_id"]) not in expected_banks or digest(row) != digest(expected_banks[str(row["_id"])]) for row in current_banks):
        raise ValueError("Kho đã đổi; không ghi đè khi rollback.")
    # Preflight every document before doing any restoration.
    if plan["bank_collection_existed"]:
        if BANKS not in db.list_collection_names():
            db.create_collection(BANKS)
        existing_ids = {row["_id"] for row in current_banks}
        for row in plan["banks"]:
            if row["_id"] not in existing_ids:
                db[BANKS].insert_one(row)
    for change in reversed(plan["changes"]):
        name, before, after = change["collection"], change["before"], change["after"]
        if current_matches(db, name, before):
            continue
        fields = ("draft", "published") if name == EXAMS else ("specialty_code", "station_bank_id", "specialty")
        updates = classification_updates(after, before, fields)
        if updates and db[name].update_one(after, updates).matched_count != 1:
            raise ValueError("Nguồn vừa thay đổi; đã dừng rollback.")
    for name in SOURCES:
        restore_indexes(db, plan, name)
    if plan["bank_collection_existed"]:
        restore_indexes(db, plan, BANKS)
    assert_scope_unchanged(db, plan)
    if any(not current_matches(db, change["collection"], change["before"]) for change in plan["changes"]):
        raise ValueError("Rollback chưa hoàn tất.")


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("dry-run", "apply", "verify", "rollback"))
    parser.add_argument("--database", required=True)
    parser.add_argument("--plan", type=Path, required=True)
    parser.add_argument("--mapping", type=Path)
    parser.add_argument("--confirm-sha256")
    args = parser.parse_args()
    # Environment can explicitly select an isolated server; otherwise use .env.
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from config.config import Settings
    settings = Settings()
    uri = os.environ.get("OSCE_MIGRATION_URI") or settings.DATABASE_URL or settings.MONGO_URI
    client = MongoClient(uri, serverSelectionTimeoutMS=5000, connectTimeoutMS=5000, socketTimeoutMS=15000)
    try:
        db = client[args.database]
        target = digest({"nodes": sorted(str(node) for node in client.nodes or [client.address]), "database": db.name})
        if args.command == "dry-run":
            mapping = json.loads(args.mapping.read_text(encoding="utf-8")) if args.mapping else None
            plan = build_plan(db, target, mapping)
            # Never overwrite a backup from an earlier run.
            with args.plan.open("x", encoding="utf-8") as stream:
                stream.write(json_util.dumps(plan, json_options=json_util.CANONICAL_JSON_OPTIONS, ensure_ascii=False, indent=2))
            summary = {key: plan[key] for key in ("database", "inventory", "issues")}
            summary["sha256"] = digest(plan)
            print(json.dumps(summary, ensure_ascii=False, indent=2))
            return
        plan = json_util.loads(args.plan.read_text(encoding="utf-8"))
        if plan["database"] != db.name or plan["target"] != target:
            raise ValueError("Máy chủ/database không khớp bản kế hoạch.")
        if args.command in ("apply", "rollback") and args.confirm_sha256 != digest(plan):
            raise ValueError("Cần --confirm-sha256 trùng bản kế hoạch đã xem xét.")
        {"apply": apply_plan, "verify": verify_plan, "rollback": rollback_plan}[args.command](db, plan)
        print(f"{args.command}: OK ({db.name})")
    finally:
        client.close()


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Mongo exceptions can contain connection details; keep CLI output private.
        print(str(error) if isinstance(error, ValueError) else f"Migration stopped: {type(error).__name__}", file=sys.stderr)
        raise SystemExit(1)
