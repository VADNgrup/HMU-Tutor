from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

from beanie import PydanticObjectId

from helpers import MediaAssetHelper, ResultHelper, VideoCheckpointStationHelper
from models.enums import QuestionType, RecordStatus, ResultStatus, StationType
from models.result import BaseResult, VideoCheckpointResult, VideoCheckpointResultItem
from models.station_attempt import StationAttempt
from models.video_checkpoint_station import VideoCheckpointStation
from schemas.agent_grading import TheoryItemGrade
from schemas.theory_station import TheoryGradingItem, TheoryGradingPayload
from schemas.video_checkpoint_station import (
    VideoCheckpointAttemptGrade,
    VideoCheckpointGradingPayload,
    VideoCheckpointItemGrade,
    VideoCheckpointResultView,
    VideoCheckpointStationExamView,
)
from service.agent_service.theory_grader import TheoryGrader
from service.crud.video_checkpoint_station_service import VideoCheckpointStationService
from service.exam.station_type_handler import StationTypeHandler
from service.media.media_service import MediaAssetService


class VideoCheckpointStationHandler(StationTypeHandler):
    station_type = StationType.VIDEO_CHECKPOINT

    def __init__(self):
        self.helper = VideoCheckpointStationHelper()
        self.station_service = VideoCheckpointStationService()
        self.result_helper = ResultHelper()
        self.media_helper = MediaAssetHelper()
        self.media_service = MediaAssetService()
        self.theory_grader = TheoryGrader()

    async def sample_stations(
        self, station_bank_ids: List[PydanticObjectId], count: int
    ) -> List[VideoCheckpointStation]:
        return await self.helper.sample_random(
            {"station_bank_id": {"$in": station_bank_ids}, "status": RecordStatus.ACTIVE},
            size=count,
        )

    def attempt_snapshot(self, station: VideoCheckpointStation) -> Dict[str, Any]:
        return {"time_limit": station.time_limit}

    def max_score(self, station: VideoCheckpointStation) -> float:
        return self.station_service.max_score(station)

    async def get_station(self, station_id: PydanticObjectId) -> VideoCheckpointStation:
        return await self.helper.get_by_id(station_id)

    async def to_exam_view(self, station: VideoCheckpointStation) -> VideoCheckpointStationExamView:
        asset = await self.media_helper.get_by_id(station.video_asset_id)
        video_url = ""
        if asset:
            try:
                video_url = self.media_service.minio_client.presigned_get_url(
                    asset.object_key, expires=timedelta(minutes=60)
                )
            except Exception:
                video_url = ""
        return self.station_service.to_exam_view(station, video_url)

    def _parse_options(self, raw_val: Any) -> List[str]:
        if isinstance(raw_val, str):
            return [x.strip() for x in raw_val.split(",") if x.strip()]
        if isinstance(raw_val, list):
            res = []
            for item in raw_val:
                if isinstance(item, str):
                    res.extend([x.strip() for x in item.split(",") if x.strip()])
                elif item is not None:
                    res.append(str(item).strip())
            return res
        return []

    async def grade_submission(
        self, attempt: StationAttempt, station: VideoCheckpointStation, payload: Dict[str, Any]
    ) -> VideoCheckpointResult:
        raw_answers = payload or {}
        result = await self.result_helper.get_by_attempt(attempt.id)

        if not result:
            items: List[VideoCheckpointResultItem] = []
            for cp in station.checkpoints:
                raw_val = raw_answers.get(str(cp.id))
                is_mcq = cp.question_type in (QuestionType.SINGLE_CHOICE, QuestionType.MULTIPLE_CHOICE)
                if is_mcq:
                    selected = self._parse_options(raw_val)
                    items.append(
                        VideoCheckpointResultItem(
                            ref_id=cp.id,
                            question_type=cp.question_type,
                            selected_options=selected,
                        )
                    )
                else:
                    text = raw_val if isinstance(raw_val, str) else None
                    items.append(
                        VideoCheckpointResultItem(
                            ref_id=cp.id,
                            question_type=cp.question_type,
                            answer_text=text,
                        )
                    )

            result = VideoCheckpointResult(
                attempt_id=attempt.id,
                session_id=attempt.session_id,
                status=ResultStatus.PENDING,
                items=items,
            )
            return await self.result_helper.create(result)

        if result.status == ResultStatus.GRADED:
            return result

        for item in result.items:
            raw_val = raw_answers.get(str(item.ref_id))
            if raw_val is not None:
                is_mcq = item.question_type in (QuestionType.SINGLE_CHOICE, QuestionType.MULTIPLE_CHOICE)
                if is_mcq:
                    item.selected_options = self._parse_options(raw_val)
                else:
                    item.answer_text = raw_val if isinstance(raw_val, str) else None

        await result.save()
        return result

    def result_score(self, result: BaseResult) -> Optional[float]:
        if result.status != ResultStatus.GRADED:
            return None
        return sum(item.score or 0.0 for item in result.items)

    async def build_grading_payload(
        self, attempt: StationAttempt, station: VideoCheckpointStation, result: VideoCheckpointResult
    ) -> VideoCheckpointGradingPayload:
        raw_answers: Dict[str, Any] = {}
        for item in result.items:
            if item.selected_options is not None:
                raw_answers[str(item.ref_id)] = item.selected_options
            elif item.answer_text is not None:
                raw_answers[str(item.ref_id)] = item.answer_text
        return VideoCheckpointGradingPayload(attempt_id=attempt.id, station=station, raw_answers=raw_answers)

    async def grade_batch(
        self, payloads: List[VideoCheckpointGradingPayload]
    ) -> List[VideoCheckpointAttemptGrade]:
        short_payloads: List[TheoryGradingPayload] = []
        for payload in payloads:
            station: VideoCheckpointStation = payload.station
            raw_answers = payload.raw_answers
            short_items: List[TheoryGradingItem] = []
            for cp in station.checkpoints:
                if cp.question_type == QuestionType.SHORT_ANSWER:
                    short_items.append(
                        TheoryGradingItem(
                            ref_id=cp.id,
                            question_content=cp.question_content,
                            accepted_answers=cp.accepted_answers,
                            max_score=cp.score,
                            student_answer=raw_answers.get(str(cp.id)),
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

        attempt_grades: List[VideoCheckpointAttemptGrade] = []
        for payload in payloads:
            station: VideoCheckpointStation = payload.station
            raw_answers = payload.raw_answers
            item_grades: List[VideoCheckpointItemGrade] = []

            for cp in station.checkpoints:
                raw_val = raw_answers.get(str(cp.id))
                if cp.question_type == QuestionType.SINGLE_CHOICE:
                    selected = self._parse_options(raw_val)
                    expected = [a.strip() for a in cp.accepted_answers if a.strip()]
                    is_correct = bool(selected and (selected == expected or (len(selected) == 1 and selected[0] in expected)))
                    score = cp.score if is_correct else 0.0
                    feedback = cp.explanation if cp.explanation else ("Chính xác" if is_correct else "Chưa chính xác")
                    item_grades.append(
                        VideoCheckpointItemGrade(ref_id=cp.id, is_correct=is_correct, score=score, feedback=feedback)
                    )
                elif cp.question_type == QuestionType.MULTIPLE_CHOICE:
                    selected = set(self._parse_options(raw_val))
                    expected = set(a.strip() for a in cp.accepted_answers if a.strip())
                    is_correct = bool(selected and selected == expected)
                    score = cp.score if is_correct else 0.0
                    feedback = cp.explanation if cp.explanation else ("Chính xác" if is_correct else "Chưa chính xác")
                    item_grades.append(
                        VideoCheckpointItemGrade(ref_id=cp.id, is_correct=is_correct, score=score, feedback=feedback)
                    )
                else:
                    ai_grade = ai_grades.get((payload.attempt_id, cp.id))
                    if ai_grade is not None:
                        item_grades.append(
                            VideoCheckpointItemGrade(
                                ref_id=cp.id,
                                is_correct=ai_grade.is_correct,
                                score=ai_grade.score,
                                feedback=ai_grade.feedback,
                            )
                        )
                    else:
                        answer = (raw_val if isinstance(raw_val, str) else "").strip().lower()
                        accepted = [a.strip().lower() for a in cp.accepted_answers if a]
                        is_correct = any(a in answer or answer in a for a in accepted) if answer else False
                        score = cp.score if is_correct else 0.0
                        feedback = "Chính xác" if is_correct else "Chưa chính xác"
                        item_grades.append(
                            VideoCheckpointItemGrade(
                                ref_id=cp.id, is_correct=is_correct, score=score, feedback=feedback
                            )
                        )

            attempt_grades.append(
                VideoCheckpointAttemptGrade(attempt_id=payload.attempt_id, items=item_grades)
            )

        return attempt_grades

    async def apply_grade(self, attempt_grade: VideoCheckpointAttemptGrade) -> float:
        result = await self.result_helper.get_by_attempt(attempt_grade.attempt_id)
        if not result or result.status == ResultStatus.GRADED:
            return 0.0

        graded_by_ref = {item.ref_id: item for item in attempt_grade.items}
        total_score = 0.0
        for result_item in result.items:
            graded_item = graded_by_ref.get(result_item.ref_id)
            if not graded_item:
                continue
            result_item.is_correct = graded_item.is_correct
            result_item.score = graded_item.score
            result_item.feedback = graded_item.feedback
            total_score += graded_item.score

        result.status = ResultStatus.GRADED
        result.graded_at = datetime.utcnow()
        await result.save()
        return total_score

    async def to_result_view(
        self,
        attempt: StationAttempt,
        station: Optional[VideoCheckpointStation],
        result: Optional[VideoCheckpointResult],
    ) -> VideoCheckpointResultView:
        return await self.station_service.to_result_view(attempt, station, result)
