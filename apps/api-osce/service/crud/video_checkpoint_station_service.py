from typing import Any, Dict, List, Optional

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import MediaAssetHelper, StationBankHelper, VideoCheckpointStationHelper
from models.enums import MediaType, QuestionType, RecordStatus, ResultStatus, StationType
from models.result import VideoCheckpointResult
from models.station_attempt import StationAttempt
from models.video_checkpoint_station import VideoCheckpointItem, VideoCheckpointStation
from schemas.video_checkpoint_station import (
    VideoCheckpointItemExamView,
    VideoCheckpointItemIn,
    VideoCheckpointResultItemView,
    VideoCheckpointResultView,
    VideoCheckpointStationCreate,
    VideoCheckpointStationExamView,
    VideoCheckpointStationPut,
)


class VideoCheckpointStationService:
    def __init__(self):
        self.helper = VideoCheckpointStationHelper()
        self.bank_helper = StationBankHelper()
        self.media_helper = MediaAssetHelper()

    async def create(
        self, payload: VideoCheckpointStationCreate, current_user_id: PydanticObjectId
    ) -> VideoCheckpointStation:
        await self._check_bank(payload.station_bank_id)
        await self._check_video_asset(payload.video_asset_id)

        station = VideoCheckpointStation(
            station_bank_id=payload.station_bank_id,
            title=payload.title,
            time_limit=payload.time_limit,
            video_asset_id=payload.video_asset_id,
            instruction=payload.instruction,
            checkpoints=self._build_checkpoints(payload.checkpoints),
            created_by=current_user_id,
        )
        return await self.helper.create(station)

    async def put_content(
        self, station_id: PydanticObjectId, payload: VideoCheckpointStationPut
    ) -> VideoCheckpointStation:
        station = await self._get_or_404(station_id)

        if payload.station_bank_id != station.station_bank_id:
            await self._check_bank(payload.station_bank_id)

        if payload.video_asset_id != station.video_asset_id:
            await self._check_video_asset(payload.video_asset_id)

        checkpoints = self._build_checkpoints(payload.checkpoints)
        update_data = {
            "title": payload.title,
            "station_bank_id": payload.station_bank_id,
            "time_limit": payload.time_limit,
            "video_asset_id": payload.video_asset_id,
            "instruction": payload.instruction,
            "checkpoints": [cp.model_dump(by_alias=True) for cp in checkpoints],
        }
        return await self.helper.update(station.id, update_data)

    async def publish(self, station_id: PydanticObjectId) -> VideoCheckpointStation:
        station = await self._get_or_404(station_id)
        if not station.checkpoints:
            raise HTTPException(status_code=400, detail="Cannot publish a station with no checkpoints")
        return await self.helper.update(station.id, {"status": RecordStatus.ACTIVE})

    async def deactivate(self, station_id: PydanticObjectId) -> VideoCheckpointStation:
        station = await self._get_or_404(station_id)
        return await self.helper.update(station.id, {"status": RecordStatus.INACTIVE})

    async def soft_delete(self, station_id: PydanticObjectId) -> VideoCheckpointStation:
        station = await self._get_or_404(station_id)
        return await self.helper.update(station.id, {"status": RecordStatus.DELETED})

    async def get_detail(self, station_id: PydanticObjectId) -> VideoCheckpointStation:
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

    def to_exam_view(self, station: VideoCheckpointStation, video_url: str) -> VideoCheckpointStationExamView:
        return VideoCheckpointStationExamView(
            id=station.id,
            title=station.title,
            time_limit=station.time_limit,
            video_asset_id=station.video_asset_id,
            video_url=video_url,
            instruction=station.instruction,
            checkpoints=[
                VideoCheckpointItemExamView(
                    id=cp.id,
                    timestamp_seconds=cp.timestamp_seconds,
                    question_content=cp.question_content,
                    question_type=cp.question_type,
                    options=cp.options,
                    time_limit_seconds=cp.time_limit_seconds,
                )
                for cp in station.checkpoints
            ],
        )

    def max_score(self, station: VideoCheckpointStation) -> float:
        return sum(cp.score for cp in station.checkpoints)

    async def to_result_view(
        self,
        attempt: StationAttempt,
        station: Optional[VideoCheckpointStation],
        result: Optional[VideoCheckpointResult],
    ) -> VideoCheckpointResultView:
        items: List[VideoCheckpointResultItemView] = []
        if station and result:
            result_by_id = {item.ref_id: item for item in result.items}
            for cp in station.checkpoints:
                saved = result_by_id.get(cp.id)
                is_mcq = cp.question_type in (QuestionType.SINGLE_CHOICE, QuestionType.MULTIPLE_CHOICE)

                selected_options = None
                if saved and is_mcq and saved.selected_options is not None:
                    opts = []
                    for s in saved.selected_options:
                        if isinstance(s, str):
                            opts.extend([x.strip() for x in s.split(",") if x.strip()])
                        elif s is not None:
                            opts.append(str(s).strip())
                    selected_options = opts
                correct_options = [a.strip() for a in cp.accepted_answers if a.strip()] if is_mcq else None

                answer_text = saved.answer_text if (saved and not is_mcq) else None
                accepted_answers = cp.accepted_answers if not is_mcq else None

                items.append(
                    VideoCheckpointResultItemView(
                        ref_id=cp.id,
                        timestamp_seconds=cp.timestamp_seconds,
                        question_content=cp.question_content,
                        question_type=cp.question_type,
                        options=cp.options if is_mcq else None,
                        selected_options=selected_options,
                        correct_options=correct_options,
                        answer_text=answer_text,
                        accepted_answers=accepted_answers,
                        is_correct=saved.is_correct if saved else None,
                        max_score=cp.score,
                        score=saved.score if saved else None,
                        explanation=cp.explanation,
                        feedback=saved.feedback if saved else None,
                    )
                )
        elif result:
            for item in result.items:
                items.append(
                    VideoCheckpointResultItemView(
                        ref_id=item.ref_id,
                        timestamp_seconds=0,
                        question_content="",
                        question_type=item.question_type,
                        options=None,
                        selected_options=item.selected_options,
                        correct_options=None,
                        answer_text=item.answer_text,
                        accepted_answers=None,
                        is_correct=item.is_correct,
                        max_score=0.0,
                        score=item.score,
                        explanation=None,
                        feedback=item.feedback,
                    )
                )

        total_score = sum(i.score for i in items if i.score is not None) if result else None
        max_total = sum(i.max_score for i in items) if items else (station.time_limit if station else None)

        return VideoCheckpointResultView(
            attempt_id=attempt.id,
            station_id=attempt.station_id,
            index=attempt.index,
            attempt_status=attempt.status,
            graded_at=result.graded_at if result else None,
            station_title=station.title if station else None,
            status=result.status if result else None,
            total_score=total_score,
            max_score=self.max_score(station) if station else max_total,
            items=items,
        )

    def _build_checkpoints(self, items: List[VideoCheckpointItemIn]) -> List[VideoCheckpointItem]:
        checkpoints: List[VideoCheckpointItem] = []
        for item in items:
            checkpoints.append(
                VideoCheckpointItem(
                    id=item.id or PydanticObjectId(),
                    timestamp_seconds=item.timestamp_seconds,
                    question_content=item.question_content,
                    question_type=item.question_type,
                    options=item.options,
                    accepted_answers=item.accepted_answers,
                    score=item.score,
                    time_limit_seconds=item.time_limit_seconds,
                    explanation=item.explanation,
                )
            )
        return checkpoints

    async def _get_or_404(self, station_id: PydanticObjectId) -> VideoCheckpointStation:
        station = await self.helper.get_by_id(station_id)
        if not station:
            raise HTTPException(status_code=404, detail="Video checkpoint station not found")
        return station

    async def _check_bank(self, bank_id: PydanticObjectId) -> None:
        bank = await self.bank_helper.get_by_id(bank_id)
        if not bank:
            raise HTTPException(status_code=404, detail="Station bank not found")
        if bank.type != StationType.VIDEO_CHECKPOINT:
            raise HTTPException(
                status_code=400,
                detail=f"Station bank type must be VIDEO_CHECKPOINT, got {bank.type}",
            )

    async def _check_video_asset(self, asset_id: PydanticObjectId) -> None:
        asset = await self.media_helper.get_by_id(asset_id)
        if not asset:
            raise HTTPException(status_code=404, detail="Video asset not found")
        if asset.media_type != MediaType.VIDEO:
            raise HTTPException(
                status_code=400,
                detail=f"Media asset must be of type VIDEO, got {asset.media_type}",
            )
