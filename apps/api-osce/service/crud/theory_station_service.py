from typing import Any, Dict, Optional

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import MediaAssetHelper, StationBankHelper, TheoryStationHelper
from models.enums import RecordStatus, ResultStatus, StationType
from models.media_asset import MediaAsset
from models.result import TheoryResult
from models.station_attempt import StationAttempt
from models.theory_station import TheoryQuestion, TheoryStation
from schemas.theory_station import (
    TheoryGradingItem,
    TheoryGradingPayload,
    TheoryQuestionExamView,
    TheoryResultItemView,
    TheoryResultView,
    TheoryStationCreate,
    TheoryStationExamView,
    TheoryStationPut,
)
from schemas.media_asset import MediaAssetView
from service.crud.station_bank_service import StationBankService
from service.station_library_service import StationLibraryService


class TheoryStationService:
    def __init__(self):
        self.helper = TheoryStationHelper()
        self.bank_helper = StationBankHelper()
        self.media_helper = MediaAssetHelper()

    async def create(self, payload: TheoryStationCreate, current_user_id: PydanticObjectId) -> TheoryStation:
        await self._check_bank(payload.station_bank_id)
        await self._check_media_exists(payload.theory_questions)

        station = TheoryStation(
            station_bank_id=payload.station_bank_id,
            title=payload.title,
            time_limit=payload.time_limit,
            theory_questions=self._build_questions(payload.theory_questions),
            created_by=current_user_id,
        )
        return await self.helper.create(station)

    async def put_content(self, station_id: PydanticObjectId, payload: TheoryStationPut) -> TheoryStation:
        station = await self._get_or_404(station_id)

        await self._check_bank(payload.station_bank_id, allow_unmapped=payload.station_bank_id == station.station_bank_id)

        await self._check_media_exists(payload.theory_questions)

        questions = self._build_questions(payload.theory_questions)
        update_data = {
            "title": payload.title,
            "station_bank_id": payload.station_bank_id,
            "time_limit": payload.time_limit,
            "theory_questions": [q.model_dump(by_alias=True) for q in questions],
        }
        return await self.helper.update(station.id, update_data)

    async def publish(self, station_id: PydanticObjectId) -> TheoryStation:
        station = await self._get_or_404(station_id)
        await self._check_bank(station.station_bank_id)
        await StationLibraryService().assert_ready(station, StationType.THEORY)
        if not station.theory_questions:
            raise HTTPException(status_code=400, detail="Cannot publish a station with no questions")
        return await self.helper.update(station.id, {"status": RecordStatus.ACTIVE})

    async def deactivate(self, station_id: PydanticObjectId) -> TheoryStation:
        station = await self._get_or_404(station_id)
        return await self.helper.update(station.id, {"status": RecordStatus.INACTIVE})

    async def soft_delete(self, station_id: PydanticObjectId) -> TheoryStation:
        station = await self._get_or_404(station_id)
        return await self.helper.update(station.id, {"status": RecordStatus.DELETED})

    async def get_detail(self, station_id: PydanticObjectId) -> TheoryStation:
        return await self._get_or_404(station_id)

    async def list_stations(
        self,
        search_text: str = "",
        station_bank_id: Optional[PydanticObjectId] = None,
        status: Optional[RecordStatus] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Dict[str, Any]:
        return await self.helper.list_stations(
            search_text=search_text,
            station_bank_id=station_bank_id,
            status=status,
            page=page,
            page_size=page_size,
        )

    def to_exam_view(self, station: TheoryStation) -> TheoryStationExamView:
        return TheoryStationExamView(
            id=station.id,
            title=station.title,
            time_limit=station.time_limit,
            questions=[
                TheoryQuestionExamView(
                    id=q.id,
                    question_content=q.question_content,
                    media_asset_id=q.media_asset_id,
                )
                for q in station.theory_questions
            ],
        )

    def max_score(self, station: TheoryStation) -> float:
        return sum(q.score for q in station.theory_questions)

    async def to_result_view(
        self,
        attempt: StationAttempt,
        station: Optional[TheoryStation],
        result: Optional[TheoryResult],
    ) -> TheoryResultView:
        items = []
        if station and result:
            result_by_id = {item.ref_id: item for item in result.items}
            media_ids = {q.media_asset_id for q in station.theory_questions if q.media_asset_id}
            snap = getattr(station, "_osce_snapshot", None)
            media = snap.assets if snap else await self.media_helper.get_all(
                {"_id": {"$in": list(media_ids)}}, limit=len(media_ids)
            ) if media_ids else []
            media_by_id = {asset.id: asset for asset in media}

            for question in station.theory_questions:
                saved = result_by_id.get(question.id)
                items.append(TheoryResultItemView(
                    ref_id=question.id,
                    question_content=question.question_content,
                    media_asset_id=question.media_asset_id,
                    media=self._media_view(media_by_id.get(question.media_asset_id)),
                    accepted_answers=question.accepted_answers,
                    explanation=question.explanation,
                    max_score=question.score,
                    answer_text=saved.answer_text if saved else None,
                    is_correct=saved.is_correct if saved else None,
                    score=saved.score if saved else None,
                    feedback=saved.feedback if saved else None,
                ))

            question_ids = {question.id for question in station.theory_questions}
            items.extend(
                TheoryResultItemView(
                    ref_id=item.ref_id,
                    answer_text=item.answer_text,
                    is_correct=item.is_correct,
                    score=item.score,
                    feedback=item.feedback,
                )
                for item in result.items
                if item.ref_id not in question_ids
            )
        elif result:
            items = [
                TheoryResultItemView(
                    ref_id=item.ref_id,
                    answer_text=item.answer_text,
                    is_correct=item.is_correct,
                    score=item.score,
                    feedback=item.feedback,
                )
                for item in result.items
            ]

        total_score = None
        if result and result.status == ResultStatus.GRADED:
            total_score = sum(item.score or 0.0 for item in result.items)

        return TheoryResultView(
            attempt_id=attempt.id,
            station_id=attempt.station_id,
            index=attempt.index,
            attempt_status=attempt.status,
            graded_at=result.graded_at if result else None,
            station_title=station.title if station else None,
            status=result.status if result else None,
            total_score=total_score,
            max_score=self.max_score(station) if station else None,
            items=items,
        )

    @staticmethod
    def _media_view(asset: Optional[MediaAsset]) -> Optional[MediaAssetView]:
        if not asset:
            return None
        return MediaAssetView(
            id=asset.id,
            media_type=asset.media_type,
            mime_type=asset.mime_type,
            original_filename=asset.original_filename,
            size_bytes=asset.size_bytes,
        )


    def build_grading_payload(
        self,
        attempt_id: PydanticObjectId,
        station: TheoryStation,
        raw_answers: Dict[str, str],
    ) -> TheoryGradingPayload:
        return TheoryGradingPayload(
            attempt_id=attempt_id,
            station_title=station.title,
            items=[
                TheoryGradingItem(
                    ref_id=q.id,
                    question_content=q.question_content,
                    accepted_answers=q.accepted_answers,
                    max_score=q.score,
                    student_answer=raw_answers.get(str(q.id)),
                )
                for q in station.theory_questions
            ],
        )

    async def _check_bank(self, station_bank_id: PydanticObjectId, *, allow_unmapped: bool = False) -> None:
        bank = await self.bank_helper.get_by_id(station_bank_id)
        if not bank:
            raise HTTPException(status_code=404, detail="Station bank not found")
        await StationBankService.check_bank_specialty(bank, allow_unmapped=allow_unmapped)

    def _build_questions(self, questions_in) -> list:
        return [
            TheoryQuestion(
                _id=q.id if q.id else PydanticObjectId(),
                question_content=q.question_content,
                explanation=q.explanation,
                media_asset_id=q.media_asset_id,
                accepted_answers=q.accepted_answers,
                score=q.score,
            )
            for q in questions_in
        ]

    async def _check_media_exists(self, questions) -> None:
        ids = {q.media_asset_id for q in questions if q.media_asset_id}
        if not ids:
            return
        found = await self.media_helper.get_all({"_id": {"$in": list(ids)}}, limit=len(ids))
        found_ids = {asset.id for asset in found}
        missing = ids - found_ids
        if missing:
            raise HTTPException(status_code=400, detail=f"media_asset_id not found: {[str(m) for m in missing]}")

    async def _get_or_404(self, station_id: PydanticObjectId) -> TheoryStation:
        station = await self.helper.get_by_id(station_id)
        if not station or station.status == RecordStatus.DELETED:
            raise HTTPException(status_code=404, detail="Theory station not found")
        return station
