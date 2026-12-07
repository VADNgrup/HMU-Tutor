from datetime import datetime
from typing import Any, Dict, List, Optional
from pymongo.errors import DuplicateKeyError

from beanie import PydanticObjectId

from helpers import InterviewStationHelper, MessageHelper, PatientProfileHelper, ResultHelper, RubricHelper
from service.crud.interview_station_service import InterviewStationService
from models.enums import MessageContentType, MessageSender, RecordStatus, ResultStatus, StationType
from models.interview_station import InterviewStation
from models.message import Message
from models.result import BaseResult, InterviewResult, InterviewResultItem
from models.station_attempt import StationAttempt
from schemas.agent_grading import InterviewAttemptGrade
from schemas.interview_grading import InterviewGradingPayload, RubricCriterion, RubricLevelInfo
from schemas.interview_station import InterviewStationExamView, PatientProfileView
from service.agent_service import prompts
from service.agent_service.interview_grader import InterviewGrader
from service.exam.station_type_handler import StationTypeHandler
from service.exam.station_snapshot import resolve_patient, resolve_rubrics


def _format_transcript(messages: List[Message]) -> str:
    lines = []
    for m in messages:
        content = m.text or (m.audio.transcript if m.audio else None)
        if not content:
            continue
        speaker = "Thí sinh" if m.sender == MessageSender.STUDENT else "Bệnh nhân"
        lines.append(f"{len(lines) + 1}. {speaker}: {content}")
    return "\n".join(lines)
class InterviewStationHandler(StationTypeHandler):
    station_type = StationType.PATIENT_INTERVIEW

    def __init__(self):
        self.helper = InterviewStationHelper()
        self.message_helper = MessageHelper()
        self.result_helper = ResultHelper()
        self.rubric_helper = RubricHelper()
        self.patient_helper = PatientProfileHelper()
        self.interview_grader = InterviewGrader()
        self.station_service = InterviewStationService()

    async def sample_stations(self, station_bank_ids: List[PydanticObjectId], count: int) -> List[InterviewStation]:
        return await self.helper.sample_random(
            {"station_bank_id": {"$in": station_bank_ids}, "status": RecordStatus.ACTIVE}, size=count
        )

    def attempt_snapshot(self, station: InterviewStation) -> Dict[str, Any]:
        return {"time_limit": station.time_limit}

    def max_score(self, station: InterviewStation) -> float:
        return station.max_score

    async def get_station(self, station_id: PydanticObjectId) -> InterviewStation:
        return await self.helper.get_by_id(station_id)

    async def to_exam_view(self, station: InterviewStation) -> InterviewStationExamView:
        patient = await resolve_patient(station, self.patient_helper)
        return InterviewStationExamView(
            id=station.id,
            title=station.title,
            time_limit=station.time_limit,
            instruction=station.instruction,
            patient_profile=PatientProfileView(
                name=patient.name,
                age=patient.age,
                gender=patient.gender,
                patient_group=patient.patient_group,
                avt_id=patient.avt_id,
                description=patient.description,
            ) if patient else None,
        )

    async def on_activate(self, attempt: StationAttempt, station: InterviewStation) -> None:
        if not station.opening_message:
            return
        existing = await self.message_helper.list_by_attempt(attempt.id)
        if existing:
            return
        try:
            await self.message_helper.create(
                Message(
                    attempt_id=attempt.id,
                    sequence=0,
                    sender=MessageSender.PATIENT_AGENT,
                    message_type=MessageContentType.TEXT,
                    text=station.opening_message,
                )
            )
        except DuplicateKeyError:
            pass  # Another activation already persisted the same opening message.

    async def grade_submission(
        self, attempt: StationAttempt, station: InterviewStation, payload: Dict[str, Any]
    ) -> InterviewResult:
        existing = await self.result_helper.get_by_attempt(attempt.id)
        if existing:
            return existing

        messages = await self.message_helper.list_by_attempt(attempt.id)
        has_student_messages = any(m.sender == MessageSender.STUDENT for m in messages)
        status = ResultStatus.PENDING if has_student_messages else ResultStatus.GRADED
        result = InterviewResult(
            attempt_id=attempt.id,
            session_id=attempt.session_id,
            status=status,
            max_score=station.max_score,
            awarded_score=0.0 if not has_student_messages else None,
            feedback="Thí sinh chưa thực hiện hỏi bệnh." if not has_student_messages else None,
        )
        return await self.result_helper.create(result)

    def result_score(self, result: BaseResult) -> Optional[float]:
        if result.status != ResultStatus.GRADED:
            return None
        return result.awarded_score or 0.0

    async def build_grading_payload(
        self, attempt: StationAttempt, station: InterviewStation, result: BaseResult
    ) -> InterviewGradingPayload:
        patient = await resolve_patient(station, self.patient_helper)
        rubrics = await resolve_rubrics(station, self.rubric_helper)
        messages = await self.message_helper.list_by_attempt(attempt.id)

        return InterviewGradingPayload(
            attempt_id=attempt.id,
            patient_info=prompts.patient_data(patient) if patient else {},
            instruction=station.instruction,
            rubrics=[
                RubricCriterion(
                    ref_id=r.id,
                    title=r.title,
                    description=r.description,
                    levels=[
                        RubricLevelInfo(min_score=l.min_score, max_score=l.max_score, description=l.description)
                        for l in r.levels
                    ],
                )
                for r in rubrics
            ],
            transcript=_format_transcript(messages),
        )

    async def grade_batch(self, payloads: List[InterviewGradingPayload]) -> List[InterviewAttemptGrade]:
        result = await self.interview_grader.grade(payloads)
        return result.attempts

    async def apply_grade(self, attempt_grade: InterviewAttemptGrade) -> float:
        result = await self.result_helper.get_by_attempt(attempt_grade.attempt_id)
        if not result or result.status == ResultStatus.GRADED:
            return 0.0

        items = [
            InterviewResultItem(ref_id=item.ref_id, awarded_score=item.awarded_score, feedback=item.feedback)
            for item in attempt_grade.items
        ]
        total_score = sum(item.awarded_score or 0.0 for item in items)

        result.items = items
        result.awarded_score = total_score
        result.feedback = attempt_grade.overall_feedback
        result.status = ResultStatus.GRADED
        result.graded_at = datetime.utcnow()
        await self.result_helper.save_grade_once(result)
        return total_score

    async def to_result_view(
        self,
        attempt: StationAttempt,
        station: Optional[InterviewStation],
        result: Optional[InterviewResult],
    ):
        return await self.station_service.to_result_view(attempt, station, result)
