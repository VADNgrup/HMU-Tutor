from typing import Any, Dict, List, Optional, Tuple
from models.clinical_3d_station import Clinical3DStation


class SpatialEvaluator:
    @staticmethod
    def evaluate_telemetry(
        station: Clinical3DStation,
        telemetry_payload: Optional[Dict[str, Any]]
    ) -> Tuple[float, float, List[Dict[str, Any]]]:
        if not telemetry_payload:
            details: List[Dict[str, Any]] = []
            max_telemetry_score = sum(s.weight for s in station.sockets)
            for s in station.sockets:
                details.append({
                    "socket_id": s.socket_id,
                    "label": s.label,
                    "dwell_time_seconds": 0.0,
                    "is_passed": False,
                    "score": 0.0,
                    "max_score": s.weight,
                    "feedback": "Không có dữ liệu thao tác không gian",
                })
            return 0.0, max_telemetry_score, details

        raw_dwell = telemetry_payload.get("socket_dwell_times", {})
        dwell_times: Dict[str, float] = {}
        if isinstance(raw_dwell, dict):
            for k, v in raw_dwell.items():
                try:
                    dwell_times[str(k)] = float(v)
                except (ValueError, TypeError):
                    continue

        details = []
        earned_score = 0.0
        max_telemetry_score = 0.0

        for socket in station.sockets:
            weight = socket.weight
            max_telemetry_score += weight
            dwell = dwell_times.get(socket.socket_id, 0.0)

            if socket.required_duration_seconds:
                threshold = socket.required_duration_seconds * 0.8
                if dwell >= threshold:
                    is_passed = True
                    score = weight
                    feedback = f"Thao tác đạt chuẩn ({dwell:.1f}s / {socket.required_duration_seconds:.1f}s)"
                else:
                    is_passed = False
                    score = 0.0
                    feedback = f"Thời lượng chưa đủ ({dwell:.1f}s / {socket.required_duration_seconds:.1f}s)"
            else:
                if dwell > 0.5:
                    is_passed = True
                    score = weight
                    feedback = f"Thao tác thành công ({dwell:.1f}s)"
                else:
                    is_passed = False
                    score = 0.0
                    feedback = "Chưa tiếp xúc đúng mốc giải phẫu"

            earned_score += score
            details.append({
                "socket_id": socket.socket_id,
                "label": socket.label,
                "dwell_time_seconds": round(dwell, 2),
                "is_passed": is_passed,
                "score": score,
                "max_score": weight,
                "feedback": feedback,
            })

        return earned_score, max_telemetry_score, details
