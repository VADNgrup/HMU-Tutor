from typing import Any, Dict, List, Optional, Tuple
from models.clinical_3d_station import Clinical3DStation


class ProcedureEvaluator:
    @staticmethod
    def evaluate_order(
        station: Clinical3DStation,
        telemetry_payload: Optional[Dict[str, Any]]
    ) -> Tuple[float, Optional[str]]:
        rules = station.telemetry_rules
        if not rules or not rules.enforce_order or not rules.expected_order:
            return 1.0, None

        if not telemetry_payload:
            return 0.5, "Thiếu dữ liệu telemetry quy trình"

        events: List[Dict[str, Any]] = telemetry_payload.get("events", [])
        if not events:
            return 0.5, "Không có sự kiện thao tác quy trình"

        first_seen: Dict[str, int] = {}
        for ev in events:
            sid = ev.get("socket_id")
            ts = ev.get("timestamp_ms", 0)
            if sid and sid not in first_seen:
                first_seen[sid] = ts

        actual_order = sorted(first_seen.keys(), key=lambda s: first_seen[s])
        expected = rules.expected_order

        matched_pairs = 0
        total_pairs = max(1, len(expected) - 1)

        for i in range(len(expected) - 1):
            s1 = expected[i]
            s2 = expected[i + 1]
            if s1 in first_seen and s2 in first_seen and first_seen[s1] < first_seen[s2]:
                matched_pairs += 1

        compliance_ratio = matched_pairs / total_pairs
        if compliance_ratio >= 0.8:
            return 1.0, "Quy trình thực hiện chuẩn xác"
        elif compliance_ratio >= 0.5:
            return 0.8, "Thứ tự thao tác chưa hoàn toàn tối ưu"
        else:
            return 0.6, "Thứ tự các bước bị đảo lộn"
