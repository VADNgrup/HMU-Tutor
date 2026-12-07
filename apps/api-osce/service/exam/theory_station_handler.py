import logging
from datetime import datetime
from typing import Any, Dict, List, Optional

from beanie import PydanticObjectId

from helpers import ResultHelper, TheoryStationHelper
from models.enums import RecordStatus, ResultStatus, StationType
from models.result import BaseResult, TheoryResult, TheoryResultItem
from models.station_attempt import StationAttempt
from models.theory_station import TheoryStation
from schemas.agent_grading import TheoryAttemptGrade, TheoryItemGrade
from schemas.theory_station import TheoryGradingPayload
from service.agent_service.theory_grader import TheoryGrader
from service.exam.station_type_handler import StationTypeHandler
from service.crud.theory_station_service import TheoryStationService

logger = logging.getLogger(__name__)


class TheoryStationHandler(StationTypeHandler):
    station_type = StationType.THEORY

    def __init__(self):
        self.helper = TheoryStationHelper()
        self.station_service = TheoryStationService()
        self.result_helper = ResultHelper()
        self.theory_grader = TheoryGrader()

    async def sample_stations(self, station_bank_ids: List[PydanticObjectId], count: int) -> List[TheoryStation]:
        return await self.helper.sample_random(
            {"station_bank_id": {"$in": station_bank_ids}, "status": RecordStatus.ACTIVE}, size=count
        )

    def attempt_snapshot(self, station: TheoryStation) -> Dict[str, Any]:
        return {"time_limit": station.time_limit}

    def max_score(self, station: TheoryStation) -> float:
        return self.station_service.max_score(station)

    async def get_station(self, station_id: PydanticObjectId) -> TheoryStation:
        return await self.helper.get_by_id(station_id)

    async def to_exam_view(self, station: TheoryStation):
        return self.station_service.to_exam_view(station)

    async def save_draft(
        self, attempt: StationAttempt, station: TheoryStation, payload: Dict[str, Any]
    ) -> None:
        raw_answers = payload or {}
        result = await self.result_helper.get_by_attempt(attempt.id)

        if not result:
            result = TheoryResult(
                attempt_id=attempt.id,
                session_id=attempt.session_id,
                status=ResultStatus.PENDING,
                items=[
                    TheoryResultItem(
                        ref_id=q.id,
                        answer_text=raw_answers.get(str(q.id)),
                    )
                    for q in station.theory_questions
                ],
            )
            await self.result_helper.create(result)
            return

        if result.status == ResultStatus.GRADED:
            return

        for item in result.items:
            new_answer = raw_answers.get(str(item.ref_id))
            if new_answer is not None:
                item.answer_text = new_answer
        await result.save()

    async def grade_submission(
        self, attempt: StationAttempt, station: TheoryStation, payload: Dict[str, Any]
    ) -> TheoryResult:
        raw_answers = payload or {}
        result = await self.result_helper.get_by_attempt(attempt.id)

        has_any_answer = any(
            bool((raw_answers.get(str(q.id)) or "").strip())
            for q in station.theory_questions
        )
        if not result:
            status = ResultStatus.PENDING if has_any_answer else ResultStatus.GRADED
            result = TheoryResult(
                attempt_id=attempt.id,
                session_id=attempt.session_id,
                status=status,
                graded_at=datetime.utcnow() if not has_any_answer else None,
                items=[
                    TheoryResultItem(
                        ref_id=q.id,
                        answer_text=raw_answers.get(str(q.id)),
                        score=0.0 if not has_any_answer else None,
                        is_correct=False if not has_any_answer else None,
                        feedback="Không có câu trả lời." if not has_any_answer else None,
                    )
                    for q in station.theory_questions
                ],
            )
            return await self.result_helper.create(result)

        if result.status == ResultStatus.GRADED:
            return result

        for item in result.items:
            new_answer = raw_answers.get(str(item.ref_id))
            if new_answer is not None:
                item.answer_text = new_answer

        if not any(bool((item.answer_text or "").strip()) for item in result.items):
            for item in result.items:
                item.score = 0.0
                item.is_correct = False
                item.feedback = "Không có câu trả lời."
            result.status = ResultStatus.GRADED
            result.graded_at = datetime.utcnow()

        await result.save()
        return result

    def result_score(self, result: BaseResult) -> Optional[float]:
        if result.status != ResultStatus.GRADED:
            return None
        return sum(item.score or 0.0 for item in result.items)

    async def build_grading_payload(
        self, attempt: StationAttempt, station: TheoryStation, result: TheoryResult
    ) -> TheoryGradingPayload:
        raw_answers = {
            str(item.ref_id): item.answer_text for item in result.items if item.answer_text
        }
        return self.station_service.build_grading_payload(attempt.id, station, raw_answers)

    async def grade_batch(self, payloads: List[TheoryGradingPayload]) -> List[TheoryAttemptGrade]:
        try:
            result = await self.theory_grader.grade(payloads)
            return result.attempts
        except Exception:
            logger.exception("TheoryGrader failed, falling back to keyword matching")

        fallback_attempts: List[TheoryAttemptGrade] = []
        for payload in payloads:
            item_grades: List[TheoryItemGrade] = []
            for item in payload.items:
                answer = (item.student_answer or "").strip().lower()
                accepted = [a.strip().lower() for a in (item.accepted_answers or []) if a]
                is_correct = any(a in answer or answer in a for a in accepted) if answer else False
                score = float(item.max_score) if is_correct else 0.0
                feedback = (
                    "Đạt yêu cầu"
                    if is_correct
                    else ("Không có câu trả lời." if not answer else "Chưa khớp đáp án chuẩn")
                )
                item_grades.append(
                    TheoryItemGrade(
                        ref_id=item.ref_id,
                        is_correct=is_correct,
                        score=score,
                        feedback=feedback,
                    )
                )
            fallback_attempts.append(
                TheoryAttemptGrade(attempt_id=payload.attempt_id, items=item_grades)
            )
        return fallback_attempts

    async def apply_grade(self, attempt_grade: TheoryAttemptGrade) -> float:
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
        await self.result_helper.save_grade_once(result)
        return total_score

    async def to_result_view(
        self,
        attempt: StationAttempt,
        station: Optional[TheoryStation],
        result: Optional[TheoryResult],
    ):
        return await self.station_service.to_result_view(attempt, station, result)
