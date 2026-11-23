from typing import Dict, Optional
from beanie import PydanticObjectId
from fastapi import HTTPException
from helpers import Clinical3DStationHelper, MediaAssetHelper, StationBankHelper
from models.clinical_3d_station import Clinical3DStation
from models.enums import StationType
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
        telemetry_max = sum(s.weight for s in station.sockets)
        reasoning_max = sum(q.max_score for q in station.reasoning_questions)
        return float(telemetry_max + reasoning_max)

    def to_exam_view(
        self,
        station: Clinical3DStation,
        model_url: str,
        audio_urls: Dict[str, str],
        bundle_url: Optional[str] = None,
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
            environment=environment,
            tools=tools,
            sockets=sockets,
            reasoning_questions=questions,
            bundle_url=bundle_url,
            station_code=getattr(station, "station_code", None),
        )

    async def to_result_view(
        self,
        attempt: StationAttempt,
        station: Optional[Clinical3DStation],
        result: Optional[Clinical3DResult]
    ) -> Clinical3DResultView:
        telemetry_details = []
        items = []

        socket_labels = {s.socket_id: s.label for s in (station.sockets if station else [])}
        question_map = {str(q.id): q for q in (station.reasoning_questions if station else [])}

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
                items.append(
                    {
                        "ref_id": td.socket_id,
                        "item_type": "TELEMETRY",
                        "question_content": f"Thao tác kỹ thuật: {label}",
                        "answer_text": f"Thời gian thực hiện: {td.dwell_time_seconds:.1f}s",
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
            feedback=f"Điểm thao tác thực hành 3D: {tel_s}đ • Điểm tư duy biện luận lâm sàng: {rea_s}đ",
            telemetry_details=telemetry_details,
            items=items,
        )
