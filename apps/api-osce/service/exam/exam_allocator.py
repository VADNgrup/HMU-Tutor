"""Read-only validation/allocation. No sessions, LLM requests or grade writes."""
from collections import deque
from dataclasses import dataclass, field
import random

from models.enums import RecordStatus
from models.osce_exam import ExamDefinition, OsceExam
from models.specialty import Specialty
from models.station_bank import StationBank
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

    @staticmethod
    def match(pools):
        """Augmenting paths, iterative to avoid a recursion limit on exam size."""
        owner, assigned = {}, {}
        for root in pools:
            queue, parent, seen = deque([root]), {root: None}, set()
            end = None
            while queue and end is None:
                position = queue.popleft()
                for candidate in pools[position]:
                    if candidate in seen:
                        continue
                    seen.add(candidate)
                    if candidate not in owner:
                        end = (position, candidate)
                        break
                    displaced = owner[candidate]
                    if displaced not in parent:
                        parent[displaced] = (position, candidate)
                        queue.append(displaced)
            if end is None:
                return None
            position, candidate = end
            while True:
                assigned[position] = candidate
                owner[candidate] = position
                if parent[position] is None:
                    break
                position, candidate = parent[position]
        return assigned

    async def analyze(self, definition: ExamDefinition, *, prefix="draft", cache=None):
        result = ExamAllocation()
        def issue(path, message):
            result.issues.append({"path": f"{prefix}.{path}", "message_vi": message})
        if len(definition.title) < 2:
            issue("title", "Tên đề cần ít nhất hai ký tự.")
        code = definition.specialty_code
        cache = cache if cache is not None else {}
        if code not in cache:
            specialty = await Specialty.find_one({"code": code}) if code else None
            rows = await self.catalog._station_catalog(specialty_code=code) if specialty else []
            banks = await StationBank.find({"specialty_code": code}).to_list() if specialty else []
            cache[code] = (specialty, rows, {str(bank.id) for bank in banks})
        specialty, rows, banks = cache[code]
        if not specialty:
            issue("specialty_code", "Chọn chuyên ngành có trong danh mục.")
        if not definition.positions:
            issue("positions", "Đề cần ít nhất một vị trí trạm.")
        ready = {(row["station_type"], row["station_id"]): row for row in rows if row["ready_for_exam"]}
        fixed, pools, ids = {}, {}, set()
        for index, position in enumerate(definition.positions):
            path = f"positions.{index}"
            if position.id in ids:
                issue(f"{path}.id", "ID vị trí bị trùng.")
            ids.add(position.id)
            if position.station_type is None:
                issue(f"{path}.station_type", "Chọn loại trạm.")
            if position.selection_mode == "FIXED":
                identity = (position.station_type, str(position.station_id))
                if position.bank_ids:
                    issue(f"{path}.bank_ids", "Vị trí cố định chỉ lưu một trạm, không lưu bank nguồn.")
                if position.station_id is None or identity not in ready:
                    issue(f"{path}.station_id", "Trạm không tồn tại, sai loại/chuyên ngành hoặc chưa sẵn sàng.")
                elif identity in fixed.values():
                    issue(f"{path}.station_id", "Trạm cố định đã được dùng ở vị trí khác.")
                else:
                    fixed[index] = identity
                result.availability.append({"position_id": position.id, "candidate_count": int(identity in ready)})
            else:
                selected_banks = [str(bank_id) for bank_id in position.bank_ids]
                if position.station_id is not None:
                    issue(f"{path}.station_id", "Vị trí ngẫu nhiên không lưu một trạm cố định.")
                if not selected_banks or len(set(selected_banks)) != len(selected_banks) or not set(selected_banks) <= banks:
                    issue(f"{path}.bank_ids", "Chọn các bank không trùng, tồn tại và cùng chuyên ngành của đề.")
                candidates = [identity for identity, row in ready.items() if identity[0] == position.station_type and row["station_bank_id"] in selected_banks]
                self.rng.shuffle(candidates)
                pools[index] = candidates
                result.availability.append({"position_id": position.id, "candidate_count": len(candidates)})
                if not candidates:
                    issue(f"{path}.bank_ids", "Không có trạm sẵn sàng đúng loại trong các bank đã chọn.")
        if result.issues:
            return result
        reserved = set(fixed.values())
        pools = {index: [key for key in candidates if key not in reserved] for index, candidates in pools.items()}
        matched = self.match(pools)
        if matched is None:
            for index in pools:
                issue(f"positions.{index}.bank_ids", "Các nguồn ngẫu nhiên không đủ để phân toàn đề mà không lặp trạm.")
            return result
        selected = {**fixed, **matched}
        result.assignment = [{**ready[selected[index]], "position_id": position.id, "index": index + 1,
            "time_limit": ready[selected[index]]["time_limit"] if position.station_type == "VIDEO_CHECKPOINT" else position.time_limit_override or ready[selected[index]]["time_limit"]}
            for index, position in enumerate(definition.positions)]
        return result

    async def choose_published(self, specialty_code):
        exams = await OsceExam.find({"status": RecordStatus.ACTIVE, "published.specialty_code": specialty_code}).to_list()
        self.rng.shuffle(exams)
        cache = {}
        for exam in exams:
            allocation = await self.analyze(exam.published, prefix="published", cache=cache)
            if allocation.valid:
                return exam, allocation
        return None
