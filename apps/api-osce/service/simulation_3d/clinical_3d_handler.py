from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
from beanie import PydanticObjectId
from helpers import Clinical3DStationHelper, MediaAssetHelper, ResultHelper
from models.clinical_3d_station import Clinical3DStation
from models.enums import RecordStatus, ResultStatus, StationRuntimeMode, StationType
from models.result import BaseResult, Clinical3DResult, Clinical3DResultItem, Clinical3DTelemetryDetail
from models.station_attempt import StationAttempt
from schemas.agent_grading import TheoryItemGrade
from schemas.clinical_3d_station import (
    Clinical3DAttemptGrade,
    Clinical3DItemGrade,
    Clinical3DResultView,
    Clinical3DStationExamView,
)
from schemas.theory_station import TheoryGradingItem, TheoryGradingPayload
from service.agent_service.theory_grader import TheoryGrader
from service.crud.clinical_3d_station_service import Clinical3DStationService
from service.exam.station_type_handler import StationTypeHandler
from service.media.media_service import MediaAssetService
from service.simulation_3d.engine.procedure_evaluator import ProcedureEvaluator
from service.simulation_3d.engine.spatial_evaluator import SpatialEvaluator
from service.simulation_3d.engine.template_evaluator import TemplateEvaluator
from service.exam.station_snapshot import resolve_asset


class Clinical3DGradingPayload:
    def __init__(self, attempt_id: PydanticObjectId, station: Clinical3DStation, raw_answers: Dict[str, Any]):
        self.attempt_id = attempt_id
        self.station = station
        self.raw_answers = raw_answers


class Clinical3DStationHandler(StationTypeHandler):
    station_type = StationType.CLINICAL_3D

    def __init__(self):
        self.helper = Clinical3DStationHelper()
        self.station_service = Clinical3DStationService()
        self.result_helper = ResultHelper()
        self.media_helper = MediaAssetHelper()
        self.media_service = MediaAssetService()
        self.theory_grader = TheoryGrader()

    async def sample_stations(
        self, station_bank_ids: List[PydanticObjectId], count: int
    ) -> List[Clinical3DStation]:
        return await self.helper.sample_random(
            {"station_bank_id": {"$in": station_bank_ids}, "status": RecordStatus.ACTIVE},
            size=count,
        )

    def attempt_snapshot(self, station: Clinical3DStation) -> Dict[str, Any]:
        return {"time_limit": station.time_limit}

    def max_score(self, station: Clinical3DStation) -> float:
        return self.station_service.max_score(station)

    async def get_station(self, station_id: PydanticObjectId) -> Clinical3DStation:
        return await self.helper.get_by_id(station_id)

    async def to_exam_view(self, station: Clinical3DStation) -> Clinical3DStationExamView:
        model_url = ""
        if station.model_asset_id:
            model_asset = await resolve_asset(station, station.model_asset_id, self.media_helper)
            if model_asset:
                try:
                    model_url = self.media_service.minio_client.presigned_get_url(
                        model_asset.object_key,
                        expires=timedelta(minutes=60),
                        response_headers={"response-cache-control": "public, max-age=31536000, immutable"},
                    )
                except Exception:
                    model_url = ""

        audio_urls: Dict[str, str] = {}
        for socket in station.sockets:
            if socket.feedback.audio_asset_id:
                audio_asset = await resolve_asset(station, socket.feedback.audio_asset_id, self.media_helper)
                if audio_asset:
                    try:
                        audio_url = self.media_service.minio_client.presigned_get_url(
                            audio_asset.object_key,
                            expires=timedelta(minutes=60),
                            response_headers={"response-cache-control": "public, max-age=31536000, immutable"},
                        )
                        audio_urls[socket.socket_id] = audio_url
                    except Exception:
                        continue

        bundle_url = ""
        if station.bundle_entry_asset_id:
            bundle_asset = await resolve_asset(station, station.bundle_entry_asset_id, self.media_helper)
            if bundle_asset:
                try:
                    bundle_url = self.media_service.minio_client.presigned_get_url(
                        bundle_asset.object_key,
                        expires=timedelta(minutes=60),
                        response_headers={"response-cache-control": "no-cache"},
                    )
                except Exception:
                    bundle_url = ""

        if not bundle_url and station.bundle_prefix:
            try:
                bundle_url = self.media_service.minio_client.presigned_get_url(
                    f"{station.bundle_prefix}index.html",
                    expires=timedelta(minutes=60),
                    response_headers={"response-cache-control": "no-cache"},
                )
            except Exception:
                bundle_url = ""

        template_payload: Optional[Dict[str, Any]] = None
        if station.runtime_mode == StationRuntimeMode.DECLARATIVE_TEMPLATE and station.template_config:
            cfg = station.template_config
            visual_url = ""
            if cfg.visual_asset_id:
                v_asset = await resolve_asset(station, cfg.visual_asset_id, self.media_helper)
                if v_asset:
                    try:
                        headers = {"response-cache-control": "public, max-age=31536000, immutable"}
                        if v_asset.content_encoding == "br":
                            headers["response-content-encoding"] = "br"
                        visual_url = self.media_service.minio_client.presigned_get_url(
                            v_asset.object_key,
                            expires=timedelta(minutes=60),
                            response_headers=headers,
                        )
                    except Exception:
                        visual_url = ""

            audio_url = ""
            if cfg.audio_asset_id:
                a_asset = await resolve_asset(station, cfg.audio_asset_id, self.media_helper)
                if a_asset:
                    try:
                        audio_url = self.media_service.minio_client.presigned_get_url(
                            a_asset.object_key,
                            expires=timedelta(minutes=60),
                            response_headers={"response-cache-control": "public, max-age=31536000, immutable"},
                        )
                    except Exception:
                        audio_url = ""

            if cfg.media_mode == "MODEL_3D" and visual_url and not model_url:
                model_url = visual_url

            points_view = []
            for p in cfg.points:
                if cfg.hide_markers:
                    points_view.append({"id": p.id, "label": p.label})
                else:
                    points_view.append({
                        "id": p.id,
                        "label": p.label,
                        "x": p.x,
                        "y": p.y,
                        "position3D": p.position3D,
                    })

            template_payload = {
                "media_mode": cfg.media_mode,
                "visual_url": visual_url,
                "image_width": cfg.image_width,
                "image_height": cfg.image_height,
                "audio_url": audio_url,
                "interaction_type": cfg.interaction_type.value,
                "hide_markers": cfg.hide_markers,
                "prompt": cfg.prompt,
                "points": points_view,
                "sequence_items": cfg.sequence_items,
                "sequence_anchors": [a.model_dump() for a in cfg.sequence_anchors],
                "regions": [{"id": r.id, "vertices": r.vertices} for r in cfg.regions],
                "duration_seconds": cfg.duration_seconds,
                "practice_max_score": cfg.practice_max_score,
            }

        return self.station_service.to_exam_view(
            station, model_url, audio_urls, bundle_url, template_payload
        )

    def _extract_payload_parts(self, payload: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, Any]]:
        raw_answers = payload.get("answers") if isinstance(payload, dict) else None
        if not isinstance(raw_answers, dict):
            raw_answers = {k: v for k, v in (payload or {}).items() if k not in ("telemetry", "answers")}
        telemetry_payload = (
            payload.get("telemetry", {})
            if isinstance(payload, dict) and isinstance(payload.get("telemetry"), dict)
            else {}
        )
        return raw_answers, telemetry_payload

    def _evaluate_telemetry_parts(
        self, station: Clinical3DStation, telemetry_payload: Dict[str, Any]
    ) -> Tuple[float, List[Clinical3DTelemetryDetail]]:
        if station.runtime_mode == StationRuntimeMode.DECLARATIVE_TEMPLATE:
            final_telemetry_score, _, raw_details = TemplateEvaluator.evaluate(
                station, telemetry_payload
            )
            order_penalty = 1.0
        else:
            raw_telemetry_score, _, raw_details = SpatialEvaluator.evaluate_telemetry(
                station, telemetry_payload
            )
            order_penalty, _ = ProcedureEvaluator.evaluate_order(station, telemetry_payload)
            final_telemetry_score = round(raw_telemetry_score * order_penalty, 2)

        telemetry_details = [
            Clinical3DTelemetryDetail(
                socket_id=d["socket_id"],
                dwell_time_seconds=d["dwell_time_seconds"],
                is_passed=d["is_passed"],
                score=round(d["score"] * order_penalty, 2),
                max_score=d["max_score"],
                feedback=d["feedback"],
            )
            for d in raw_details
        ]
        return final_telemetry_score, telemetry_details

    async def save_draft(
        self, attempt: StationAttempt, station: Clinical3DStation, payload: Dict[str, Any]
    ) -> None:
        raw_answers, telemetry_payload = self._extract_payload_parts(payload)
        has_telemetry = bool(telemetry_payload)
        result = await self.result_helper.get_by_attempt(attempt.id)

        if not result:
            tel_score = 0.0
            tel_details: List[Clinical3DTelemetryDetail] = []
            if has_telemetry:
                tel_score, tel_details = self._evaluate_telemetry_parts(station, telemetry_payload)

            reasoning_items: List[Clinical3DResultItem] = []
            for q in station.reasoning_questions:
                user_val = raw_answers.get(str(q.id))
                ans_text = user_val if isinstance(user_val, str) else None
                reasoning_items.append(
                    Clinical3DResultItem(
                        ref_id=q.id,
                        item_type="REASONING",
                        answer_text=ans_text,
                    )
                )

            draft_result = Clinical3DResult(
                attempt_id=attempt.id,
                session_id=attempt.session_id,
                status=ResultStatus.PENDING,
                telemetry_score=tel_score,
                reasoning_score=0.0,
                total_score=tel_score,
                max_score=self.station_service.max_score(station),
                telemetry_details=tel_details,
                items=reasoning_items,
            )
            await self.result_helper.create(draft_result)
            return

        if result.status == ResultStatus.GRADED:
            return

        if has_telemetry:
            tel_score, tel_details = self._evaluate_telemetry_parts(station, telemetry_payload)
            result.telemetry_score = tel_score
            result.telemetry_details = tel_details
            result.total_score = tel_score

        for item in result.items:
            user_val = raw_answers.get(str(item.ref_id))
            if user_val is not None:
                item.answer_text = user_val if isinstance(user_val, str) else None

        await result.save()

    async def grade_submission(
        self, attempt: StationAttempt, station: Clinical3DStation, payload: Dict[str, Any]
    ) -> Clinical3DResult:
        raw_answers, telemetry_payload = self._extract_payload_parts(payload)
        has_telemetry = bool(telemetry_payload)

        result = await self.result_helper.get_by_attempt(attempt.id)
        if not result:
            final_telemetry_score, telemetry_details = self._evaluate_telemetry_parts(
                station, telemetry_payload
            )
            has_any_answer = any(
                bool((raw_answers.get(str(q.id)) or "").strip())
                for q in station.reasoning_questions
            )
            status = ResultStatus.PENDING if has_any_answer else ResultStatus.GRADED
            reasoning_items: List[Clinical3DResultItem] = []
            for q in station.reasoning_questions:
                user_val = raw_answers.get(str(q.id))
                ans_text = user_val if isinstance(user_val, str) else None
                reasoning_items.append(
                    Clinical3DResultItem(
                        ref_id=q.id,
                        item_type="REASONING",
                        answer_text=ans_text,
                        score=0.0 if not has_any_answer else None,
                        is_correct=False if not has_any_answer else None,
                        feedback="Không có câu trả lời." if not has_any_answer else None,
                    )
                )

            result = Clinical3DResult(
                attempt_id=attempt.id,
                session_id=attempt.session_id,
                status=status,
                telemetry_score=final_telemetry_score,
                reasoning_score=0.0,
                total_score=final_telemetry_score,
                max_score=self.station_service.max_score(station),
                telemetry_details=telemetry_details,
                items=reasoning_items,
                graded_at=datetime.utcnow() if not has_any_answer else None,
            )
            return await self.result_helper.create(result)

        if result.status == ResultStatus.GRADED:
            return result

        has_saved_telemetry = bool(result.telemetry_details) or (result.telemetry_score or 0.0) > 0.0
        if has_telemetry or not has_saved_telemetry:
            final_telemetry_score, telemetry_details = self._evaluate_telemetry_parts(
                station, telemetry_payload
            )
            result.telemetry_score = final_telemetry_score
            result.telemetry_details = telemetry_details

        for item in result.items:
            user_val = raw_answers.get(str(item.ref_id))
            if user_val is not None:
                item.answer_text = user_val if isinstance(user_val, str) else None

        if not any(bool((item.answer_text or "").strip()) for item in result.items):
            for item in result.items:
                item.score = 0.0
                item.is_correct = False
                item.feedback = "Không có câu trả lời."
            result.reasoning_score = 0.0
            result.total_score = result.telemetry_score
            result.status = ResultStatus.GRADED
            result.graded_at = datetime.utcnow()

        await result.save()
        return result

    def result_score(self, result: BaseResult) -> Optional[float]:
        if result.status != ResultStatus.GRADED:
            return None
        if isinstance(result, Clinical3DResult):
            return result.total_score
        return None

    async def build_grading_payload(
        self, attempt: StationAttempt, station: Clinical3DStation, result: Clinical3DResult
    ) -> Clinical3DGradingPayload:
        raw_answers: Dict[str, Any] = {}
        for item in result.items:
            if item.answer_text is not None:
                raw_answers[str(item.ref_id)] = item.answer_text
        return Clinical3DGradingPayload(attempt_id=attempt.id, station=station, raw_answers=raw_answers)

    async def grade_batch(
        self, payloads: List[Clinical3DGradingPayload]
    ) -> List[Clinical3DAttemptGrade]:
        short_payloads: List[TheoryGradingPayload] = []
        for payload in payloads:
            station: Clinical3DStation = payload.station
            raw_answers = payload.raw_answers
            short_items: List[TheoryGradingItem] = []
            for q in station.reasoning_questions:
                student_ans = (raw_answers.get(str(q.id)) or "").strip()
                if not student_ans:
                    continue
                short_items.append(
                    TheoryGradingItem(
                        ref_id=q.id,
                        question_content=q.question_content,
                        accepted_answers=q.accepted_keywords,
                        max_score=q.max_score,
                        student_answer=student_ans,
                    )
                )
            if short_items:
                short_payloads.append(
                    TheoryGradingPayload(
                        attempt_id=payload.attempt_id,
                        station_title=station.title,
                        items=short_items,
                    )
                )

        ai_grades: Dict[Tuple[PydanticObjectId, PydanticObjectId], TheoryItemGrade] = {}
        if short_payloads:
            try:
                ai_result = await self.theory_grader.grade(short_payloads)
                for attempt_grade in ai_result.attempts:
                    for item_grade in attempt_grade.items:
                        ai_grades[(attempt_grade.attempt_id, item_grade.ref_id)] = item_grade
            except Exception:
                pass

        attempt_grades: List[Clinical3DAttemptGrade] = []
        for payload in payloads:
            station: Clinical3DStation = payload.station
            raw_answers = payload.raw_answers
            item_grades: List[Clinical3DItemGrade] = []

            for q in station.reasoning_questions:
                raw_val = raw_answers.get(str(q.id))
                student_ans = (raw_val if isinstance(raw_val, str) else "").strip()
                if not student_ans:
                    item_grades.append(
                        Clinical3DItemGrade(
                            ref_id=q.id,
                            is_correct=False,
                            score=0.0,
                            feedback="Không có câu trả lời.",
                        )
                    )
                    continue

                ai_grade = ai_grades.get((payload.attempt_id, q.id))
                if ai_grade is not None:
                    item_grades.append(
                        Clinical3DItemGrade(
                            ref_id=q.id,
                            is_correct=ai_grade.is_correct,
                            score=ai_grade.score,
                            feedback=ai_grade.feedback,
                        )
                    )
                else:
                    answer = student_ans.lower()
                    accepted = [a.strip().lower() for a in q.accepted_keywords if a]
                    is_correct = any(a in answer or answer in a for a in accepted) if answer else False
                    score = q.max_score if is_correct else 0.0
                    feedback = "Chính xác" if is_correct else "Chưa chính xác"
                    item_grades.append(
                        Clinical3DItemGrade(
                            ref_id=q.id, is_correct=is_correct, score=score, feedback=feedback
                        )
                    )

            attempt_grades.append(
                Clinical3DAttemptGrade(attempt_id=payload.attempt_id, items=item_grades)
            )

        return attempt_grades

    async def apply_grade(self, attempt_grade: Clinical3DAttemptGrade) -> float:
        result = await self.result_helper.get_by_attempt(attempt_grade.attempt_id)
        if not result or result.status == ResultStatus.GRADED or not isinstance(result, Clinical3DResult):
            return 0.0

        graded_by_ref = {item.ref_id: item for item in attempt_grade.items}
        reasoning_score = 0.0
        for result_item in result.items:
            graded_item = graded_by_ref.get(result_item.ref_id)
            if not graded_item:
                continue
            result_item.is_correct = graded_item.is_correct
            result_item.score = graded_item.score
            result_item.feedback = graded_item.feedback
            reasoning_score += graded_item.score

        result.reasoning_score = round(reasoning_score, 2)
        result.total_score = round(result.telemetry_score + result.reasoning_score, 2)
        result.status = ResultStatus.GRADED
        result.graded_at = datetime.utcnow()
        await self.result_helper.save_grade_once(result)
        return result.total_score

    async def to_result_view(
        self,
        attempt: StationAttempt,
        station: Optional[Clinical3DStation],
        result: Optional[Clinical3DResult],
    ) -> Clinical3DResultView:
        return await self.station_service.to_result_view(attempt, station, result)
