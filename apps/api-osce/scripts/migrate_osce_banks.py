"""Reviewed OSCE bank mapping. Default: read-only; never initializes Beanie.

Mutations require a reviewed report, explicit mapping, durable backup and audit.
No stations, users, specialties, exams, assets or histories are rewritten.
"""

import argparse
from collections import Counter, defaultdict
from contextlib import contextmanager
from copy import deepcopy
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import sys

from bson import ObjectId, json_util


COLLECTIONS = {
    "THEORY": "OSCE_theory_stations",
    "PATIENT_INTERVIEW": "OSCE_interview_stations",
    "VIDEO_CHECKPOINT": "OSCE_video_checkpoint_stations",
    "CLINICAL_3D": "OSCE_clinical_3d_stations",
}
PROTECTED = (*COLLECTIONS.values(), "OSCE_patient_profile", "OSCE_rubrics", "OSCE_media_assets",
             "OSCE_results", "OSCE_sessions", "OSCE_station_attempts", "OSCE_messages", "OSCE_exams", "users", "specialties")
FORMAT = "osce-bank-mapping-v1"
INDEXES = {
    "specialties": [("code_1", [("code", 1)], True, None)],
    "OSCE_station_bank": [("specialty_code_1_subject_1", [("specialty_code", 1), ("subject", 1)], False, None)],
    "OSCE_exams": [("code_1", [("code", 1)], True, None)],
    "OSCE_sessions": [("active_user_id_1", [("active_user_id", 1)], True, {"active_user_id": {"$type": "objectId"}})],
    "OSCE_station_attempts": [("session_id_1_index_1", [("session_id", 1), ("index", 1)], True, None),
                              ("session_id_1", [("session_id", 1)], True, {"status": "ACTIVE"})],
}


class ReportInputError(ValueError):
    """Only these controlled messages are safe to expose in CLI output."""


def fingerprint(value):
    encoded = json_util.dumps(value, json_options=json_util.CANONICAL_JSON_OPTIONS, sort_keys=True)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def load_mapping(path):
    if path is None:
        return {}
    try:
        value = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as error:
        raise ReportInputError("Không đọc được file mapping JSON.") from error
    items = value.get("banks") if isinstance(value, dict) else value
    if not isinstance(items, list):
        raise ReportInputError("Mapping phải là danh sách hoặc object có danh sách banks.")
    result = {}
    for item in items:
        if not isinstance(item, dict) or not isinstance(item.get("bank_id"), str) or not ObjectId.is_valid(item["bank_id"]):
            raise ReportInputError("Mapping có bank_id không hợp lệ.")
        bank_id = str(ObjectId(item["bank_id"]))
        if bank_id in result or not isinstance(item.get("specialty_code"), str) or not item["specialty_code"].strip():
            raise ReportInputError("Mapping có bank_id trùng hoặc thiếu specialty_code.")
        result[bank_id] = item
    return result


def _suggest(bank, specialties):
    existing = bank.get("specialty_code")
    if existing:
        return (existing, "ALREADY_MAPPED") if existing in specialties else (None, "INVALID_EXISTING_CODE")
    name = (bank.get("specialty") or "").strip().casefold()
    if not name:
        return None, "SPECIALTY_MISSING"
    # Group labels must never silently become one of their child specialties.
    if any(s["major_specialty"].strip().casefold() == name for s in specialties.values()):
        return None, "MAJOR_SPECIALTY_REQUIRES_REVIEW"
    matches = [code for code, s in specialties.items() if s["name"].strip().casefold() == name]
    if len(matches) == 1:
        return matches[0], "EXACT_NAME_REQUIRES_REVIEW"
    return None, "AMBIGUOUS_NAME" if matches else "NO_EXACT_MATCH"


def _index_review(database):
    installed, missing, conflicts = {}, [], []
    for collection, definitions in INDEXES.items():
        read = getattr(database[collection], "index_information", None)
        if not callable(read):
            installed[collection] = None  # Read-only test adapter deliberately only exposes find.
            continue
        indexes = read()
        installed[collection] = indexes
        for name, keys, unique, partial in definitions:
            found = indexes.get(name)
            if found is None:
                missing.append(f"{collection}.{name}")
            elif list(found.get("key", [])) != keys or bool(found.get("unique")) != unique or found.get("partialFilterExpression") != partial:
                conflicts.append(f"{collection}.{name}")
    claims = Counter(row.get("active_user_id") for row in database["OSCE_sessions"].find({}, {"active_user_id": 1}, max_time_ms=5000) if isinstance(row.get("active_user_id"), ObjectId))
    attempts, active = Counter(), Counter()
    for row in database["OSCE_station_attempts"].find({}, {"session_id": 1, "index": 1, "status": 1}, max_time_ms=5000):
        attempts[(row.get("session_id"), row.get("index"))] += 1
        if row.get("status") == "ACTIVE": active[row.get("session_id")] += 1
    codes = Counter(row.get("code") for row in database["OSCE_exams"].find({}, {"code": 1}, max_time_ms=5000))
    duplicate_counts = {"active_claims": sum(n > 1 for n in claims.values()), "attempt_positions": sum(n > 1 for n in attempts.values()),
                        "active_attempts": sum(n > 1 for n in active.values()), "exam_codes": sum(n > 1 for n in codes.values())}
    return {"installed": installed, "missing": missing, "conflicts": conflicts, "duplicate_counts": duplicate_counts,
            "note": "Chỉ kiểm tra; không tạo, sửa hoặc xóa index. Index thiếu sẽ được tạo khi khởi động backend sau khi đã kiểm tra dữ liệu."}


def build_report(database, mapping=None, *, target=None):
    """Read-only find/list-index operations; never model initialization or writes."""
    mapping = mapping or {}
    specialty_rows = list(database["specialties"].find(
        {}, {"_id": 0, "name": 1, "code": 1, "major_specialty": 1}, max_time_ms=5000,
    ))
    code_counts = Counter(row.get("code") for row in specialty_rows)
    specialties = {s["code"]: s for s in specialty_rows if all(isinstance(s.get(key), str) and s[key].strip() for key in ("name", "code", "major_specialty")) and code_counts[s["code"]] == 1}
    banks = sorted(database["OSCE_station_bank"].find({}, max_time_ms=5000), key=lambda row: str(row["_id"]))
    bank_ids = {row["_id"] for row in banks}
    media_ids = {row["_id"] for row in database["OSCE_media_assets"].find({}, {"_id": 1}, max_time_ms=5000)}
    patient_ids = {row["_id"] for row in database["OSCE_patient_profile"].find({}, {"_id": 1}, max_time_ms=5000)}
    rubric_stations = {row["station_id"] for row in database["OSCE_rubrics"].find(
        {}, {"station_id": 1}, max_time_ms=5000,
    ) if row.get("station_id")}
    counts = defaultdict(Counter)
    active_counts = defaultdict(Counter)
    missing = defaultdict(Counter)
    orphan_counts = Counter()
    projection = {
        "_id": 1, "station_bank_id": 1, "status": 1, "patient_profile_id": 1,
        "video_asset_id": 1, "model_asset_id": 1, "referenced_library_asset_ids": 1,
        "owned_asset_ids": 1, "template_config.visual_asset_id": 1,
        "template_config.audio_asset_id": 1, "theory_questions.media_asset_id": 1,
        "bundle_entry_asset_id": 1, "tools.model_asset_id": 1, "sockets.feedback.audio_asset_id": 1,
    }
    for station_type, collection in COLLECTIONS.items():
        for row in database[collection].find({}, projection, max_time_ms=5000):
            bank_id = row.get("station_bank_id")
            if bank_id not in bank_ids:
                orphan_counts[station_type] += 1
                continue
            counts[bank_id][station_type] += 1
            if row.get("status") == "ACTIVE":
                active_counts[bank_id][station_type] += 1
            issues = set()
            if station_type == "PATIENT_INTERVIEW":
                if row.get("patient_profile_id") not in patient_ids:
                    issues.add("PATIENT_NOT_FOUND")
                if row["_id"] not in rubric_stations:
                    issues.add("RUBRIC_MISSING")
            refs = {row.get("video_asset_id"), row.get("model_asset_id"), row.get("bundle_entry_asset_id")}
            template = row.get("template_config") or {}
            refs.update((template.get("visual_asset_id"), template.get("audio_asset_id")))
            refs.update(row.get("referenced_library_asset_ids") or [])
            refs.update(row.get("owned_asset_ids") or [])
            refs.update(question.get("media_asset_id") for question in row.get("theory_questions") or [])
            refs.update(tool.get("model_asset_id") for tool in row.get("tools") or [])
            refs.update((socket.get("feedback") or {}).get("audio_asset_id") for socket in row.get("sockets") or [])
            if (refs - {None}) - media_ids:
                issues.add("MEDIA_NOT_FOUND")
            if station_type == "VIDEO_CHECKPOINT" and not row.get("video_asset_id"):
                issues.add("VIDEO_NOT_ASSIGNED")
            missing[bank_id].update(issues)

    entries, mapping_issues = [], []
    for bank in banks:
        bank_id = str(bank["_id"])
        before_hash = fingerprint(bank)
        proposed, reason = _suggest(bank, specialties)
        explicit = mapping.get(bank_id)
        if explicit:
            proposed = explicit["specialty_code"]
            reason = "EXPLICIT_MAPPING_REQUIRES_REVIEW"
            if proposed not in specialties:
                mapping_issues.append({"bank_id": bank_id, "code": "BAD_SPECIALTY"})
                proposed = None
            if explicit.get("expected_before_hash") and explicit["expected_before_hash"] != before_hash:
                mapping_issues.append({"bank_id": bank_id, "code": "BEFORE_HASH_CONFLICT"})
        entries.append({
            "bank_id": bank_id, "title": bank.get("title"), "specialty": bank.get("specialty"),
            "subject": bank.get("subject"), "type": bank.get("type"),
            "specialty_code": bank.get("specialty_code"), "proposed_specialty_code": proposed,
            "reason": reason, "expected_before_hash": before_hash,
            "station_counts": {key: counts[bank["_id"]][key] for key in COLLECTIONS},
            "active_station_counts": {key: active_counts[bank["_id"]][key] for key in COLLECTIONS},
            "missing_dependencies": dict(sorted(missing[bank["_id"]].items())),
        })
    for bank_id in sorted(set(mapping) - {str(value) for value in bank_ids}):
        mapping_issues.append({"bank_id": bank_id, "code": "BANK_NOT_FOUND"})
    open_users = Counter(row.get("user_id") for row in database["OSCE_sessions"].find(
        {"exam_id": None, "purpose": {"$ne": "PREVIEW"}, "initialization_state": {"$ne": "FAILED"}, "status": {"$in": ["CREATED", "IN_PROGRESS", "FINALIZING"]}},
        {"user_id": 1}, max_time_ms=5000,
    ))
    users = Counter()
    for row in database["users"].find({}, {"specialty_code": 1}, max_time_ms=5000):
        code = row.get("specialty_code")
        users["missing_code" if not code else "invalid_code" if code not in specialties else "valid_code"] += 1
    data = {
        "mode": "DRY_RUN", "writes_performed": 0, "banks": entries,
        "target": target,
        "specialties": sorted(specialties.values(), key=lambda row: row["code"]),
        "specialty_issues": {"duplicate_codes": sorted(str(code) for code, count in code_counts.items() if count > 1), "invalid_documents": sum(not all(isinstance(s.get(k), str) and s[k].strip() for k in ("name", "code", "major_specialty")) for s in specialty_rows)},
        "account_codes": dict(users),
        "indexes": _index_review(database),
        "mapping_issues": mapping_issues,
        "orphan_station_counts": {key: orphan_counts[key] for key in COLLECTIONS},
        "legacy_open_sessions": {
            "total": sum(open_users.values()),
            "users_with_multiple_open_sessions": sum(count > 1 for count in open_users.values()),
        },
    }
    return {**data, "report_hash": fingerprint(data), "generated_at": datetime.now(timezone.utc).isoformat()}


def _seal(value):
    return {**value, "checksum": fingerprint(value)}


def _load_backup(path, target):
    try:
        bundle = json_util.loads(Path(path).read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as error:
        raise ReportInputError("Không đọc được backup JSON/BSON.") from error
    if not isinstance(bundle, dict):
        raise ReportInputError("Backup không hợp lệ.")
    checksum = bundle.pop("checksum", None)
    if bundle.get("format") != FORMAT or checksum != fingerprint(bundle) or bundle.get("target") != target:
        raise ReportInputError("Backup sai checksum/phiên bản hoặc không thuộc DB đích.")
    bundle["checksum"] = checksum
    return bundle


def _durable_json(path, value):
    # Exclusive creation: never overwrite a previous backup.
    with Path(path).open("x", encoding="utf-8") as stream:
        stream.write(json_util.dumps(value, json_options=json_util.CANONICAL_JSON_OPTIONS, ensure_ascii=False))
        stream.write("\n")
        stream.flush()
        os.fsync(stream.fileno())


@contextmanager
def _migration_lock(backup):
    """OS file lock is released even if the process dies; the marker may remain."""
    path = Path(str(backup) + ".lock")
    with path.open("a+b") as stream:
        if stream.tell() == 0:
            stream.write(b"0"); stream.flush()
        stream.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as error:
            raise ReportInputError("Backup này đang được tiến trình migration khác sử dụng.") from error
        try:
            yield
        finally:
            stream.seek(0)
            if os.name == "nt":
                msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(stream.fileno(), fcntl.LOCK_UN)


def _read_audit(path, checksum, *, repair=False):
    if not Path(path).exists():
        return []
    raw = Path(path).read_bytes()
    events, previous, offset = [], checksum, 0
    for line in raw.splitlines(keepends=True):
        try:
            event = json.loads(line)
        except (ValueError, UnicodeDecodeError) as error:
            if repair and not line.endswith(b"\n"):
                # Only a torn final append is recoverable. INTENT was fsynced
                # BEFORE every Mongo write, so it remains in the valid prefix.
                with Path(path).open("r+b") as stream:
                    stream.truncate(offset); stream.flush(); os.fsync(stream.fileno())
                break
            raise ReportInputError("Audit bị hỏng; không được tự đoán trạng thái DB.") from error
        digest = event.pop("checksum", None)
        if event.get("previous") != previous or digest != fingerprint(event):
            raise ReportInputError("Chuỗi checksum audit không hợp lệ.")
        event["checksum"] = digest
        events.append(event); previous = digest; offset += len(line)
    if repair and raw and not raw.endswith(b"\n") and offset == len(raw):
        with Path(path).open("ab") as stream:
            stream.write(b"\n"); stream.flush(); os.fsync(stream.fileno())
    return events


def _audit(path, bundle, events, action, bank_id=None, **detail):
    event = _seal({"previous": events[-1]["checksum"] if events else bundle["checksum"], "action": action,
                   "bank_id": bank_id, "at": datetime.now(timezone.utc).isoformat(), **detail})
    with Path(path).open("a", encoding="utf-8") as stream:
        stream.write(json.dumps(event, ensure_ascii=False) + "\n"); stream.flush(); os.fsync(stream.fileno())
    events.append(event)


def _collection_digest(database, name, query=None):
    rows = sorted(database[name].find(query or {}, max_time_ms=5000), key=lambda row: str(row.get("_id")))
    return {"count": len(rows), "hash": fingerprint(rows)}


def _protected_state(database, ids):
    state = {name: _collection_digest(database, name) for name in PROTECTED}
    state["unselected_banks"] = _collection_digest(database, "OSCE_station_bank", {"_id": {"$nin": ids}})
    return state


def _cas_filter(document):
    # Atomic exact-document comparison also detects a newly added field.
    # BSON field order is preserved in the backup (no sort_keys on storage).
    return {"_id": document["_id"], "$expr": {"$eq": ["$$ROOT", {"$literal": document}]}}


def _preflight(database, mapping, expected_hash, target):
    if not mapping:
        raise ReportInputError("Apply cần mapping có ít nhất một bank được duyệt.")
    report = build_report(database, mapping, target=target)
    if report["report_hash"] != expected_hash:
        raise ReportInputError("Report đã thay đổi hoặc hash không đúng; hãy dry-run và duyệt lại.")
    if report["mapping_issues"] or report["specialty_issues"]["duplicate_codes"] or report["specialty_issues"]["invalid_documents"]:
        raise ReportInputError("Mapping/danh mục còn lỗi; chưa ghi bất kỳ bank nào.")
    if report["indexes"]["conflicts"] or any(report["indexes"]["duplicate_counts"].values()):
        raise ReportInputError("Index/dữ liệu unique còn xung đột; cần xử lý riêng trước, script không sửa index.")
    for row in report["banks"]:
        if row["bank_id"] in mapping and mapping[row["bank_id"]].get("expected_before_hash") != row["expected_before_hash"]:
            raise ReportInputError("Mỗi bank trong mapping phải có expected_before_hash chính xác.")
    return report


def _check_rows(database, bundle, events):
    intended = {e["bank_id"] for e in events if e["action"] == "APPLY_INTENT"}
    rows = []
    for plan in bundle["banks"]:
        current = database["OSCE_station_bank"].find_one({"_id": plan["before"]["_id"]})
        digest = fingerprint(current)
        state = "NOOP" if not plan["changed"] and digest == plan["before_hash"] else "BEFORE" if digest == plan["before_hash"] else "AFTER" if digest == plan["after_hash"] and plan["bank_id"] in intended else "CONFLICT"
        rows.append({"bank_id": plan["bank_id"], "state": state})
    return rows


def apply_mapping(database, mapping, expected_hash, backup, *, target):
    if target.get("database") != database.name:
        raise ReportInputError("Sai DB đích.")
    audit_path = Path(str(backup) + ".audit.jsonl")
    with _migration_lock(backup):
        if Path(backup).exists():
            bundle = _load_backup(backup, target)
            if bundle["mapping_hash"] != fingerprint(mapping) or bundle["report_hash"] != expected_hash:
                raise ReportInputError("Backup không khớp mapping/hash đã duyệt; không được tái sử dụng.")
        else:
            _preflight(database, mapping, expected_hash, target)
            if audit_path.exists():
                raise ReportInputError("Audit cũ tồn tại nhưng thiếu backup; cần kiểm tra trước.")
            plans = []
            for bank_id, item in sorted(mapping.items()):
                before = database["OSCE_station_bank"].find_one({"_id": ObjectId(bank_id)})
                if fingerprint(before) != item["expected_before_hash"]:
                    raise ReportInputError("Bank vừa thay đổi sau preflight; chưa ghi DB.")
                after = deepcopy(before)
                changed = before.get("specialty_code") != item["specialty_code"]
                if changed:
                    now = datetime.utcnow()
                    after.update(specialty_code=item["specialty_code"], updated_at=now.replace(microsecond=now.microsecond // 1000 * 1000))
                plans.append({"bank_id": bank_id, "before": before, "after": after, "before_hash": fingerprint(before), "after_hash": fingerprint(after), "changed": changed})
            protected = _protected_state(database, [p["before"]["_id"] for p in plans])
            # Recheck after the potentially long inventory and before backup/write.
            _preflight(database, mapping, expected_hash, target)
            bundle = _seal({"format": FORMAT, "target": target, "report_hash": expected_hash, "mapping_hash": fingerprint(mapping),
                            "created_at": datetime.now(timezone.utc).isoformat(), "banks": plans, "protected": protected})
            _durable_json(backup, bundle)
        events = _read_audit(audit_path, bundle["checksum"], repair=True)
        rows = _check_rows(database, bundle, events)
        if any(row["state"] == "CONFLICT" for row in rows):
            return {"mode": "APPLY", "status": "CONFLICT", "writes_performed": 0, "banks": rows}
        if _protected_state(database, [p["before"]["_id"] for p in bundle["banks"]]) != bundle["protected"]:
            raise ReportInputError("Dữ liệu ngoài mapping đã thay đổi; dừng để kiểm tra, không ghi đè.")
        writes = 0
        for plan, row in zip(bundle["banks"], rows):
            if row["state"] in ("AFTER", "NOOP"): continue
            _audit(audit_path, bundle, events, "APPLY_INTENT", plan["bank_id"], after_hash=plan["after_hash"])
            try:
                result = database["OSCE_station_bank"].update_one(_cas_filter(plan["before"]), {"$set": {"specialty_code": plan["after"]["specialty_code"], "updated_at": plan["after"]["updated_at"]}})
            except Exception as error:
                _audit(audit_path, bundle, events, "APPLY_UNCERTAIN", plan["bank_id"], error_type=type(error).__name__)
                return {"mode": "APPLY", "status": "UNCERTAIN", "writes_performed": writes, "banks": _check_rows(database, bundle, events)}
            if result.modified_count != 1:
                _audit(audit_path, bundle, events, "APPLY_CONFLICT", plan["bank_id"])
                return {"mode": "APPLY", "status": "CONFLICT", "writes_performed": writes, "banks": _check_rows(database, bundle, events)}
            writes += 1
            _audit(audit_path, bundle, events, "APPLIED", plan["bank_id"])
        verification = verify_mapping(database, backup, target=target)
        return {"mode": "APPLY", "status": "APPLIED" if verification["valid"] else "VERIFY_FAILED", "writes_performed": writes, "verification": verification}


def verify_mapping(database, backup, *, target):
    if target.get("database") != database.name:
        raise ReportInputError("Sai DB đích.")
    bundle = _load_backup(backup, target)
    events = _read_audit(Path(str(backup) + ".audit.jsonl"), bundle["checksum"])
    rows = _check_rows(database, bundle, events)
    current = _protected_state(database, [p["before"]["_id"] for p in bundle["banks"]])
    differences = [name for name, value in bundle["protected"].items() if current.get(name) != value]
    applied = all(row["state"] in ("AFTER", "NOOP") for row in rows)
    rolled_back = all(row["state"] in ("BEFORE", "NOOP") for row in rows) and any(e["action"] == "ROLLBACK_INTENT" for e in events)
    return {"mode": "VERIFY", "valid": (applied or rolled_back) and not differences,
            "state": "APPLIED" if applied else "ROLLED_BACK" if rolled_back else "PARTIAL_OR_CONFLICT",
            "banks": rows, "changed_protected_collections": differences}


def rollback_mapping(database, backup, *, target):
    if target.get("database") != database.name:
        raise ReportInputError("Sai DB đích.")
    with _migration_lock(backup):
        bundle = _load_backup(backup, target)
        audit_path = Path(str(backup) + ".audit.jsonl")
        events = _read_audit(audit_path, bundle["checksum"], repair=True)
        rows = _check_rows(database, bundle, events)
        if any(row["state"] == "CONFLICT" for row in rows):
            return {"mode": "ROLLBACK", "status": "CONFLICT", "writes_performed": 0, "banks": rows}
        writes = 0
        for plan, row in zip(bundle["banks"], rows):
            if row["state"] != "AFTER": continue
            changes = {"$set": {}, "$unset": {}}
            for key in ("specialty_code", "updated_at"):
                if key in plan["before"]: changes["$set"][key] = plan["before"][key]
                else: changes["$unset"][key] = ""
            _audit(audit_path, bundle, events, "ROLLBACK_INTENT", plan["bank_id"])
            try:
                result = database["OSCE_station_bank"].update_one(_cas_filter(plan["after"]), {k: v for k, v in changes.items() if v})
            except Exception as error:
                _audit(audit_path, bundle, events, "ROLLBACK_UNCERTAIN", plan["bank_id"], error_type=type(error).__name__)
                return {"mode": "ROLLBACK", "status": "UNCERTAIN", "writes_performed": writes, "banks": _check_rows(database, bundle, events)}
            if result.modified_count != 1:
                _audit(audit_path, bundle, events, "ROLLBACK_CONFLICT", plan["bank_id"])
                return {"mode": "ROLLBACK", "status": "CONFLICT", "writes_performed": writes, "banks": _check_rows(database, bundle, events)}
            writes += 1
            _audit(audit_path, bundle, events, "ROLLED_BACK", plan["bank_id"])
        result = verify_mapping(database, backup, target=target)
        return {"mode": "ROLLBACK", "status": "ROLLED_BACK" if result["valid"] else "VERIFY_FAILED", "writes_performed": writes, "verification": result}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Ánh xạ bank OSCE có báo cáo, backup, CAS và rollback; mặc định chỉ đọc.")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--apply", action="store_true", help="Áp mapping đã được duyệt")
    modes.add_argument("--verify", action="store_true", help="Đối chiếu backup/audit và DB, chỉ đọc")
    modes.add_argument("--rollback", action="store_true", help="Khôi phục đúng field đã đổi nếu không có chỉnh sửa về sau")
    parser.add_argument("--mapping", help="File JSON bank_id/specialty_code/expected_before_hash")
    parser.add_argument("--expected-report-hash", help="SHA256 report cuối cùng đã duyệt với mapping này")
    parser.add_argument("--backup", type=Path, help="Backup Extended JSON; audit/lock dùng cùng prefix")
    parser.add_argument("--database", help="Tên DB đích, bắt buộc và phải khớp cấu hình khi apply/verify/rollback")
    parser.add_argument("--output", type=Path, help="Report JSON local; không dùng đường dẫn mapping/backup/audit")
    args = parser.parse_args(argv)
    if args.apply and not (args.mapping and args.expected_report_hash and args.backup and args.database):
        parser.error("Apply cần --mapping --expected-report-hash --backup --database.")
    if (args.verify or args.rollback) and not (args.backup and args.database):
        parser.error("Verify/rollback cần --backup --database.")
    if args.expected_report_hash and (len(args.expected_report_hash) != 64 or any(ch not in "0123456789abcdef" for ch in args.expected_report_hash)):
        parser.error("expected-report-hash phải là SHA256 dạng hex chữ thường.")
    if args.output:
        inputs = [args.mapping] if args.mapping else []
        if args.backup: inputs += [args.backup, str(args.backup) + ".audit.jsonl", str(args.backup) + ".lock"]
        if any(args.output.resolve() == Path(path).resolve() for path in inputs):
            parser.error("Output không được ghi đè mapping/backup/audit/lock.")
        if (args.apply or args.rollback) and args.output.exists():
            parser.error("Output đã tồn tại; chọn file report mới trước khi ghi DB.")
    client = None
    try:
        mapping = load_mapping(args.mapping)
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
        from config.config import Settings
        from pymongo import MongoClient
        from pymongo.uri_parser import parse_uri

        settings = Settings()
        uri = settings.DATABASE_URL or settings.MONGO_URI
        if not uri: raise ReportInputError("Chưa cấu hình kết nối MongoDB.")
        parsed = parse_uri(uri)
        configured = settings.DB_NAME or parsed.get("database")
        if not configured or (args.database and args.database != configured):
            raise ReportInputError("Tên DB đích thiếu hoặc không khớp cấu hình; chưa kết nối/ghi DB.")
        # Bind review/backup to the same database and configured seeds without credentials.
        target = {"database": configured, "hosts": sorted(f"{host}:{port}" for host, port in parsed["nodelist"]), "replica_set": parsed["options"].get("replicaset")}
        client = MongoClient(uri, serverSelectionTimeoutMS=5000, connectTimeoutMS=5000,
                             socketTimeoutMS=5000, maxPoolSize=1, retryWrites=False,
                             appname="osce-bank-mapping-007")
        database = client[configured]
        if args.apply: report = apply_mapping(database, mapping, args.expected_report_hash, args.backup, target=target)
        elif args.rollback: report = rollback_mapping(database, args.backup, target=target)
        elif args.verify: report = verify_mapping(database, args.backup, target=target)
        else: report = build_report(database, mapping, target=target)
        output = json.dumps(report, ensure_ascii=False, indent=2)
        if args.output: args.output.write_text(output + "\n", encoding="utf-8")
        else: print(output)
        if report["mode"] == "DRY_RUN": return 1 if report["mapping_issues"] else 0
        if report["mode"] == "VERIFY": return 0 if report["valid"] else 1
        return 0 if report["status"] in ("APPLIED", "ROLLED_BACK") else 1
    except ReportInputError as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False), file=sys.stderr)
        return 1
    except Exception as error:
        # A write may have committed before a disconnect/output failure. Never
        # claim "no writes" here; the durable INTENT/backup is the recovery source.
        print(json.dumps({"error": type(error).__name__, "message": "Thao tác chưa hoàn tất. Với apply/rollback, kiểm tra backup/audit trước khi chạy lại." if args.apply or args.rollback else "Không lập được báo cáo; không ghi DB."}, ensure_ascii=False), file=sys.stderr)
        return 1
    finally:
        if client is not None: client.close()


if __name__ == "__main__":
    raise SystemExit(main())
