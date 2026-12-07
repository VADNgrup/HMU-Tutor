from datetime import datetime
import re
from typing import Any, Dict, Optional
from beanie import PydanticObjectId
from fastapi import HTTPException
from core.minio_client import MinioClient
from helpers import Clinical3DStationHelper, MediaAssetHelper, StationBankHelper
from models.clinical_3d_station import Clinical3DStation
from models.enums import AssetScope, RecordStatus, StationRuntimeMode, StationType
from models.media_asset import MediaAsset
from models.result import Clinical3DResult
from models.station_attempt import StationAttempt
from schemas.clinical_3d_station import (
    CameraPresetView,
    Clinical3DResultView,
    Clinical3DStationExamView,
    EnvironmentView,
    ReasoningQuestionView,
    SocketFeedbackView,
    StationSocketView,
    StationToolView,
)


class Clinical3DStationService:
    def __init__(self):
        self.helper = Clinical3DStationHelper()
        self.bank_helper = StationBankHelper()
        self.media_helper = MediaAssetHelper()

    def max_score(self, station: Clinical3DStation) -> float:
        if station.runtime_mode == StationRuntimeMode.DECLARATIVE_TEMPLATE and station.template_config:
            telemetry_max = float(station.template_config.practice_max_score)
        else:
            telemetry_max = sum(s.weight for s in station.sockets)
        reasoning_max = sum(q.max_score for q in station.reasoning_questions)
        return float(telemetry_max + reasoning_max)

    def to_exam_view(
        self,
        station: Clinical3DStation,
        model_url: str,
        audio_urls: Dict[str, str],
        bundle_url: Optional[str] = None,
        template_payload: Optional[Dict[str, Any]] = None,
    ) -> Clinical3DStationExamView:
        camera_presets = [
            CameraPresetView(name=p.name, position=p.position, target=p.target)
            for p in station.camera_presets
        ]
        environment = EnvironmentView(
            model_asset_url=model_url,
            surface_mesh_name=station.surface_mesh_name,
            camera_presets=camera_presets,
        )

        tools = [
            StationToolView(
                id=t.id,
                name=t.name,
                icon=t.icon,
                model_asset_url=None,
                interaction_type=t.interaction_type,
            )
            for t in station.tools
        ]

        sockets = [
            StationSocketView(
                socket_id=s.socket_id,
                label=s.label,
                interaction_type=s.interaction_type,
                tolerance_radius_m=s.tolerance_radius_m,
                required_duration_seconds=s.required_duration_seconds,
                required_angle_deg=s.required_angle_deg,
                required_frequency=s.required_frequency,
                weight=s.weight,
                feedback=SocketFeedbackView(
                    audio_url=audio_urls.get(s.socket_id),
                    animation_clip=s.feedback.animation_clip,
                    vfx_type=s.feedback.vfx_type,
                    haptic=s.feedback.haptic,
                ),
            )
            for s in station.sockets
        ]

        questions = [
            ReasoningQuestionView(
                id=str(q.id),
                question_content=q.question_content,
                max_score=q.max_score,
            )
            for q in station.reasoning_questions
        ]

        return Clinical3DStationExamView(
            id=str(station.id),
            title=station.title,
            specialty=station.specialty,
            time_limit=station.time_limit,
            instruction=station.instruction,
            runtime_mode=station.runtime_mode.value,
            environment=environment,
            tools=tools,
            sockets=sockets,
            reasoning_questions=questions,
            bundle_url=bundle_url,
            station_code=getattr(station, "station_code", None),
            template_config=template_payload,
        )

    async def delete_station(self, station_id: PydanticObjectId, minio_client: MinioClient) -> Dict[str, Any]:
        station = await self.helper.get_by_id(station_id)
        if not station:
            raise HTTPException(status_code=404, detail="Không tìm thấy trạm thi cần xóa")

        references = [{"station_id": station_id, "station_type": StationType.CLINICAL_3D}]
        if station.station_code:
            references.append({"content_snapshot.assets.object_key": {"$regex": "^" + re.escape(f"stations/{station.station_code}/")}})
        has_attempts = await StationAttempt.find({"$or": references}).count() > 0
        if has_attempts:
            station.status = RecordStatus.DELETED
            station.updated_at = datetime.utcnow()
            await station.save()
            return {
                "success": True,
                "message": "Đã xóa trạm thi thành công.",
                "station_id": str(station_id),
                "station_code": station.station_code or "",
                "soft_deleted": True,
            }

        deleted_storage_count = 0
        prefixes = set()
        if station.station_code:
            prefixes.add(f"stations/{station.station_code}/")
        if station.bundle_prefix and station.bundle_prefix.startswith("stations/"):
            prefixes.add(station.bundle_prefix.rstrip("/") + "/")

        for prefix in prefixes:
            try:
                deleted_storage_count += minio_client.delete_prefix(prefix)
            except Exception:
                pass

        owned_conditions: list[Dict[str, Any]] = []
        if station.owned_asset_ids:
            owned_conditions.append({"_id": {"$in": station.owned_asset_ids}})
        if station.station_code:
            owned_conditions.append({"owner_station_code": station.station_code})
            owned_conditions.append({"object_key": {"$regex": f"^stations/{station.station_code}/"}})

        if owned_conditions:
            owned_query = {
                "scope": AssetScope.STATION_OWNED,
                "$or": owned_conditions,
            }
            owned_assets = await MediaAsset.find(owned_query).to_list()
            for asset in owned_assets:
                for key in (asset.object_key, asset.preview_object_key):
                    if not key or not key.startswith("stations/"):
                        continue
                    if any(key.startswith(p) for p in prefixes):
                        continue
                    try:
                        minio_client.delete_object(key)
                        deleted_storage_count += 1
                    except Exception:
                        pass
            await MediaAsset.find(owned_query).delete()

        await station.delete()

        return {
            "success": True,
            "message": "Đã xóa trạm thi thành công.",
            "station_id": str(station_id),
            "station_code": station.station_code or "",
            "soft_deleted": False,
            "deleted_storage_count": deleted_storage_count,
        }

    async def to_result_view(
        self,
        attempt: StationAttempt,
        station: Optional[Clinical3DStation],
        result: Optional[Clinical3DResult]
    ) -> Clinical3DResultView:
        telemetry_details = []
        items = []

        socket_labels = {s.socket_id: s.label for s in (station.sockets if station else [])}
        if station and station.runtime_mode == StationRuntimeMode.DECLARATIVE_TEMPLATE and station.template_config:
            cfg = station.template_config
            for pt in cfg.points:
                socket_labels[pt.id] = pt.label
            for item in cfg.sequence_items:
                if item.get("id"):
                    socket_labels[item["id"]] = item.get("text", item["id"])
            for reg in cfg.regions:
                socket_labels[reg.id] = reg.label
        question_map = {str(q.id): q for q in (station.reasoning_questions if station else [])}

        is_template = bool(
            station and station.runtime_mode == StationRuntimeMode.DECLARATIVE_TEMPLATE
        )
        if result:
            for td in result.telemetry_details:
                label = socket_labels.get(td.socket_id, td.socket_id)
                telemetry_details.append(
                    {
                        "socket_id": td.socket_id,
                        "dwell_time_seconds": td.dwell_time_seconds,
                        "is_passed": td.is_passed,
                        "score": td.score,
                        "max_score": td.max_score,
                        "feedback": td.feedback,
                    }
                )
                if is_template:
                    answer_summary = (
                        f"Thời lượng: {td.dwell_time_seconds:.0f}s"
                        if td.dwell_time_seconds > 0
                        else ("Đạt chuẩn thực hành" if td.is_passed else "Chưa đạt chuẩn")
                    )
                else:
                    answer_summary = f"Thời gian thực hiện: {td.dwell_time_seconds:.1f}s"
                items.append(
                    {
                        "ref_id": td.socket_id,
                        "item_type": "TELEMETRY",
                        "question_content": f"Thao tác kỹ thuật: {label}",
                        "answer_text": answer_summary,
                        "accepted_answers": [f"Đạt chuẩn thực hành ({td.max_score}đ)"],
                        "is_correct": td.is_passed,
                        "score": td.score,
                        "feedback": td.feedback,
                    }
                )

            for item in result.items:
                q_obj = question_map.get(str(item.ref_id))
                items.append(
                    {
                        "ref_id": str(item.ref_id),
                        "item_type": item.item_type,
                        "question_content": q_obj.question_content if q_obj else "Câu hỏi biện luận lâm sàng",
                        "accepted_answers": q_obj.accepted_keywords if q_obj else [],
                        "answer_text": item.answer_text,
                        "is_correct": item.is_correct,
                        "score": item.score,
                        "feedback": item.feedback,
                    }
                )

        total = result.total_score if result else 0.0
        max_tot = self.max_score(station) if station else (result.max_score if result else 10.0)
        tel_s = result.telemetry_score if result else 0.0
        rea_s = result.reasoning_score if result else 0.0

        base_feedback = f"Điểm thao tác thực hành 3D: {tel_s}đ • Điểm tư duy biện luận lâm sàng: {rea_s}đ"
        if is_template and station and station.template_config and station.template_config.answer_explanation:
            explanation = station.template_config.answer_explanation.strip()
            if explanation:
                base_feedback = f"{base_feedback} • Giải thích đáp án: {explanation}"

        return Clinical3DResultView(
            attempt_id=str(attempt.id),
            session_id=str(attempt.session_id),
            index=attempt.index,
            station_title=station.title if station else "Trạm Mô phỏng 3D",
            status=result.status if result else "PENDING",
            graded_at=result.graded_at if result else None,
            telemetry_score=tel_s,
            reasoning_score=rea_s,
            total_score=total,
            max_score=max_tot,
            feedback=base_feedback,
            telemetry_details=telemetry_details,
            items=items,
        )
