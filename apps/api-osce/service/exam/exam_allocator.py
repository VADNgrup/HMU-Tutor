"""Read-only validation/allocation. No sessions, LLM requests or grade writes."""
from dataclasses import dataclass, field
import random

from models.enums import RecordStatus
from models.osce_exam import OsceExam
from models.specialty import Specialty
from service.station_library_service import StationLibraryService


@dataclass
class ExamAllocation:
    issues: list = field(default_factory=list)
    availability: list = field(default_factory=list)
    assignment: list = field(default_factory=list)

    @property
    def valid(self):
        return not self.issues

    def public(self):
        return {"valid": self.valid, "issues": self.issues, "availability": self.availability}


class ExamAllocator:
    def __init__(self, rng=None):
        self.rng = rng or random.SystemRandom()
        self.catalog = StationLibraryService()

    async def analyze(self, definition, *, prefix="draft", cache=None):
        result = ExamAllocation()
        def issue(path, message):
            result.issues.append({"path": f"{prefix}.{path}", "message_vi": message})
        if len(definition.title.strip()) < 2:
            issue("title", "Tên đề cần ít nhất hai ký tự.")
        specialty = await Specialty.find_one({"code": definition.specialty_code}) if definition.specialty_code else None
        if not specialty:
            issue("specialty_code", "Chọn chuyên ngành có trong danh mục.")
        if not definition.positions:
            issue("positions", "Đề cần ít nhất một vị trí trạm.")
        rows = []
        if specialty:
            for kind in self.catalog.STATION_MODELS:
                ids = {p.station_id for p in definition.positions if p.station_type == kind and p.station_id}
                if ids:
                    rows.extend(await self.catalog._station_catalog(specialty_code=definition.specialty_code, station_type=kind, station_ids=list(ids)))
        ready = {(row["station_type"], row["station_id"]): row for row in rows if row["ready_for_exam"]}
        seen, positions = set(), set()
        for index, position in enumerate(definition.positions):
            path = f"positions.{index}"
            if position.id in positions:
                issue(f"{path}.id", "Vị trí trạm bị trùng.")
            positions.add(position.id)
            if getattr(position, "selection_mode", "FIXED") != "FIXED":
                issue(f"{path}.station_id", "Vị trí cũ lấy ngẫu nhiên cần được chọn lại thành một trạm cụ thể.")
            identity = (position.station_type, str(position.station_id))
            valid = identity in ready
            if not valid:
                issue(f"{path}.station_id", "Chọn trạm đủ điều kiện, đúng loại và chuyên ngành của đề.")
            elif identity in seen:
                issue(f"{path}.station_id", "Trạm này đã được dùng ở vị trí khác trong đề.")
            seen.add(identity)
            result.availability.append({"position_id": position.id, "candidate_count": int(valid)})
            if valid:
                row = ready[identity]
                result.assignment.append({**row, "position_id": position.id, "index": index + 1,
                    "time_limit": row["time_limit"] if position.station_type == "VIDEO_CHECKPOINT" else position.time_limit_override or row["time_limit"]})
        return result

    async def choose_published(self, specialty_code):
        refs = await OsceExam.get_motor_collection().find({"status": RecordStatus.ACTIVE, "published.specialty_code": specialty_code}, {"_id": 1}).to_list(None)
        self.rng.shuffle(refs)
        for ref in refs:
            exam = await OsceExam.get(ref["_id"])
            if not exam or exam.status != RecordStatus.ACTIVE or not exam.published:
                continue
            allocation = await self.analyze(exam.published, prefix="published")
            if allocation.valid:
                return exam, allocation
        return None
