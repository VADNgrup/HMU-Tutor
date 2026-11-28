import math
from typing import Any, Dict, List, Optional, Tuple
from models.clinical_3d_station import Clinical3DStation, TemplateConfig, TemplatePointItem
from models.enums import TemplateInteractionType


class TemplateEvaluator:
    @staticmethod
    def _euclidean(a: List[float], b: List[float]) -> float:
        return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))

    @staticmethod
    def _parse_coords(raw: Any, expected_len: int) -> Optional[List[float]]:
        if not isinstance(raw, list) or len(raw) < expected_len:
            return None
        parsed: List[float] = []
        for item in raw[:expected_len]:
            try:
                val = float(item)
            except (TypeError, ValueError):
                return None
            if not math.isfinite(val):
                return None
            parsed.append(val)
        return parsed

    @classmethod
    def _eval_hotspot_sequence(
        cls, cfg: TemplateConfig, payload: Dict[str, Any]
    ) -> Tuple[float, float, List[Dict[str, Any]]]:
        max_score = float(cfg.practice_max_score)
        expected_ids = cfg.correct_order_ids or [p.id for p in cfg.points]
        point_map: Dict[str, TemplatePointItem] = {p.id: p for p in cfg.points}
        total_points = len(expected_ids)
        if total_points == 0:
            return 0.0, max_score, []

        per_weight = round(max_score / total_points, 4)

        if cfg.hide_markers:
            raw_picks = payload.get("picks")
            if not isinstance(raw_picks, list):
                raw_picks = []

            earned = 0.0
            details: List[Dict[str, Any]] = []
            for idx, pid in enumerate(expected_ids):
                pt = point_map.get(pid)
                label = pt.label if pt else pid
                pick = raw_picks[idx] if idx < len(raw_picks) and isinstance(raw_picks[idx], dict) else None
                if not pt or not pick:
                    details.append({
                        "socket_id": pid,
                        "label": label,
                        "dwell_time_seconds": 0.0,
                        "is_passed": False,
                        "score": 0.0,
                        "max_score": round(per_weight, 2),
                        "feedback": "Chưa chọn vị trí trên mô hình",
                    })
                    continue

                passed = False
                dist_feedback = ""
                if cfg.media_mode == "MODEL_3D" and pt.position3D:
                    coords_3d = cls._parse_coords(pick.get("position3D"), 3)
                    if coords_3d is not None:
                        dist_m = cls._euclidean(pt.position3D, coords_3d)
                        passed = dist_m <= pt.tolerance_radius_m
                        dist_feedback = f"Lệch {dist_m * 100:.1f} cm (cho phép {pt.tolerance_radius_m * 100:.1f} cm)"
                    else:
                        dist_feedback = "Thiếu hoặc sai định dạng vị trí 3D"
                else:
                    coords_2d = cls._parse_coords([pick.get("x"), pick.get("y")], 2)
                    if coords_2d is not None:
                        dist_px = cls._euclidean([pt.x, pt.y], coords_2d)
                        passed = dist_px <= pt.tolerance_radius_px
                        dist_feedback = f"Lệch {dist_px:.0f} px (cho phép {pt.tolerance_radius_px:.0f} px)"
                    else:
                        dist_feedback = "Thiếu hoặc sai định dạng vị trí trên ảnh"

                score = round(per_weight, 2) if passed else 0.0
                earned += score
                details.append({
                    "socket_id": pid,
                    "label": label,
                    "dwell_time_seconds": 0.0,
                    "is_passed": passed,
                    "score": score,
                    "max_score": round(per_weight, 2),
                    "feedback": dist_feedback or ("Định vị đạt chuẩn" if passed else "Định vị sai vị trí"),
                })

            earned = min(max_score, round(earned, 2))
            return earned, max_score, details

        selected = payload.get("selected_ids") or payload.get("point_order") or []
        if not isinstance(selected, list):
            selected = []

        earned = 0.0
        details = []
        for idx, pid in enumerate(expected_ids):
            pt = point_map.get(pid)
            label = pt.label if pt else pid
            chosen_id = selected[idx] if idx < len(selected) else None
            passed = chosen_id == pid
            score = round(per_weight, 2) if passed else 0.0
            earned += score
            details.append({
                "socket_id": pid,
                "label": label,
                "dwell_time_seconds": 0.0,
                "is_passed": passed,
                "score": score,
                "max_score": round(per_weight, 2),
                "feedback": "Đúng vị trí và thứ tự" if passed else "Chưa đúng thứ tự hoặc chưa chọn",
            })

        earned = min(max_score, round(earned, 2))
        return earned, max_score, details

    @classmethod
    def _eval_sequence(
        cls, cfg: TemplateConfig, payload: Dict[str, Any]
    ) -> Tuple[float, float, List[Dict[str, Any]]]:
        max_score = float(cfg.practice_max_score)
        expected = cfg.correct_order_ids
        item_labels = {item.get("id", ""): item.get("text", "") for item in cfg.sequence_items}
        total = len(expected)
        if total == 0:
            return 0.0, max_score, []

        submitted = payload.get("submitted_order") or payload.get("order_ids") or []
        if not isinstance(submitted, list):
            submitted = []

        per_weight = round(max_score / total, 4)
        earned = 0.0
        details: List[Dict[str, Any]] = []
        for idx, step_id in enumerate(expected):
            label = item_labels.get(step_id, step_id)
            chosen = submitted[idx] if idx < len(submitted) else None
            passed = chosen == step_id
            score = round(per_weight, 2) if passed else 0.0
            earned += score
            details.append({
                "socket_id": step_id,
                "label": f"Bước {idx + 1}: {label}",
                "dwell_time_seconds": 0.0,
                "is_passed": passed,
                "score": score,
                "max_score": round(per_weight, 2),
                "feedback": "Đúng trình tự" if passed else "Sai vị trí trong trình tự",
            })

        return min(max_score, round(earned, 2)), max_score, details

    @classmethod
    def _eval_image_region(
        cls, cfg: TemplateConfig, payload: Dict[str, Any]
    ) -> Tuple[float, float, List[Dict[str, Any]]]:
        max_score = float(cfg.practice_max_score)
        expected_set = set(cfg.correct_region_ids)
        region_labels = {r.id: r.label for r in cfg.regions}
        if not expected_set:
            return 0.0, max_score, []

        selected = payload.get("selected_region_ids") or []
        selected_set = set(selected) if isinstance(selected, list) else set()

        tp = len(selected_set & expected_set)
        fp = len(selected_set - expected_set)
        ratio = max(0.0, (tp - 0.5 * fp) / len(expected_set))
        earned = min(max_score, round(ratio * max_score, 2))
        per_weight = round(max_score / len(expected_set), 2)

        details: List[Dict[str, Any]] = []
        penalty_per_fp = round(0.5 * per_weight, 2)
        for rid in cfg.correct_region_ids:
            passed = rid in selected_set
            details.append({
                "socket_id": rid,
                "label": region_labels.get(rid, rid),
                "dwell_time_seconds": 0.0,
                "is_passed": passed,
                "score": per_weight if passed else 0.0,
                "max_score": per_weight,
                "feedback": "Chọn đúng vùng" if passed else "Bỏ sót vùng đáp án",
            })

        for rid in sorted(selected_set - expected_set):
            details.append({
                "socket_id": rid,
                "label": region_labels.get(rid, rid),
                "dwell_time_seconds": 0.0,
                "is_passed": False,
                "score": 0.0,
                "max_score": 0.0,
                "feedback": f"Chọn nhầm vùng không thuộc đáp án (trừ {penalty_per_fp}đ)",
            })

        return earned, max_score, details

    @classmethod
    def _eval_audio_count(
        cls, cfg: TemplateConfig, payload: Dict[str, Any]
    ) -> Tuple[float, float, List[Dict[str, Any]]]:
        max_score = float(cfg.practice_max_score)
        expected = cfg.expected_count or 0
        tolerance = cfg.count_tolerance or 0

        raw_count = payload.get("count")
        try:
            count_val: Optional[int] = int(raw_count) if raw_count is not None else None
        except (ValueError, TypeError):
            count_val = None

        if count_val is None:
            return 0.0, max_score, [{
                "socket_id": "audio_count",
                "label": "Đếm tần số / nhịp âm thanh",
                "dwell_time_seconds": float(cfg.duration_seconds or 0),
                "is_passed": False,
                "score": 0.0,
                "max_score": max_score,
                "feedback": "Chưa nhập kết quả đếm nhịp",
            }]

        passed = abs(count_val - expected) <= tolerance
        score = max_score if passed else 0.0
        feedback = (
            f"Chính xác ({count_val}, chuẩn {expected} ± {tolerance})"
            if passed
            else f"Chưa chính xác (nhập {count_val}, chuẩn {expected} ± {tolerance})"
        )
        return score, max_score, [{
            "socket_id": "audio_count",
            "label": "Đếm tần số / nhịp âm thanh",
            "dwell_time_seconds": float(cfg.duration_seconds or 0),
            "is_passed": passed,
            "score": score,
            "max_score": max_score,
            "feedback": feedback,
        }]

    @classmethod
    def evaluate(
        cls, station: Clinical3DStation, telemetry_payload: Optional[Dict[str, Any]]
    ) -> Tuple[float, float, List[Dict[str, Any]]]:
        cfg = station.template_config
        if not cfg:
            return 0.0, 0.0, []
        payload = telemetry_payload if isinstance(telemetry_payload, dict) else {}

        if cfg.interaction_type == TemplateInteractionType.HOTSPOT_SEQUENCE:
            return cls._eval_hotspot_sequence(cfg, payload)
        if cfg.interaction_type == TemplateInteractionType.SEQUENCE:
            return cls._eval_sequence(cfg, payload)
        if cfg.interaction_type == TemplateInteractionType.IMAGE_REGION:
            return cls._eval_image_region(cfg, payload)
        if cfg.interaction_type == TemplateInteractionType.AUDIO_COUNT:
            return cls._eval_audio_count(cfg, payload)
        return 0.0, float(cfg.practice_max_score), []
