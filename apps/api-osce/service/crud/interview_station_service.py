from typing import Any, Dict, Optional

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import InterviewStationHelper, MediaAssetHelper, PatientProfileHelper, RubricHelper, StationBankHelper
from models.enums import RecordStatus, StationType
from models.interview_station import InterviewStation
from models.media_asset import MediaAsset
from models.result import InterviewResult
from models.station_attempt import StationAttempt
from schemas.interview_station import (
    InterviewResultItemView,
    InterviewResultView,
    InterviewStationCreate,
    InterviewStationPut,
    PatientProfileResultView,
)
from schemas.media_asset import MediaAssetView
from service.crud.station_bank_service import StationBankService
from service.station_library_service import StationLibraryService
from service.exam.station_snapshot import resolve_patient, resolve_rubrics, resolve_asset


class InterviewStationService:
    def __init__(self):
        self.helper = InterviewStationHelper()
        self.bank_helper = StationBankHelper()
        self.patient_helper = PatientProfileHelper()
        self.rubric_helper = RubricHelper()
        self.media_helper = MediaAssetHelper()

    async def create(self, payload: InterviewStationCreate, current_user_id: PydanticObjectId) -> InterviewStation:
        await self._check_bank(payload.station_bank_id)
        await self._check_patient(payload.patient_profile_id)

        station = InterviewStation(**payload.model_dump(), max_score=0, created_by=current_user_id)
        return await self.helper.create(station)

    async def put_content(self, station_id: PydanticObjectId, payload: InterviewStationPut) -> InterviewStation:
        station = await self._get_or_404(station_id)
        await self._check_bank(payload.station_bank_id, allow_unmapped=payload.station_bank_id == station.station_bank_id)
        await self._check_patient(payload.patient_profile_id)

        update_data = payload.model_dump()
        update_data["station_bank_id"] = payload.station_bank_id
        update_data["patient_profile_id"] = payload.patient_profile_id
        rubrics = await resolve_rubrics(station, self.rubric_helper)
        if rubrics:
            update_data["max_score"] = self._rubric_max_score(rubrics)
        return await self.helper.update(station.id, update_data)

    async def publish(self, station_id: PydanticObjectId) -> InterviewStation:
        station = await self._get_or_404(station_id)
        await self._check_bank(station.station_bank_id)
        await StationLibraryService().assert_ready(station, StationType.PATIENT_INTERVIEW)
        update_data = {"status": RecordStatus.ACTIVE}
        rubrics = await resolve_rubrics(station, self.rubric_helper)
        if rubrics:
            update_data["max_score"] = self._rubric_max_score(rubrics)
        return await self.helper.update(station.id, update_data)

    async def deactivate(self, station_id: PydanticObjectId) -> InterviewStation:
        station = await self._get_or_404(station_id)
        return await self.helper.update(station.id, {"status": RecordStatus.INACTIVE})

    async def soft_delete(self, station_id: PydanticObjectId) -> InterviewStation:
        station = await self._get_or_404(station_id)
        return await self.helper.update(station.id, {"status": RecordStatus.DELETED})

    async def get_detail(self, station_id: PydanticObjectId) -> InterviewStation:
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

    async def to_result_view(
        self,
        attempt: StationAttempt,
        station: Optional[InterviewStation],
        result: Optional[InterviewResult],
    ) -> InterviewResultView:
        rubrics = await resolve_rubrics(station, self.rubric_helper) if station and result else []
        rubrics_by_id = {r.id: r for r in rubrics}
        result_by_id = {item.ref_id: item for item in result.items} if result else {}
        items = []
        for rubric in rubrics:
            saved = result_by_id.get(rubric.id)
            items.append(InterviewResultItemView(
                ref_id=rubric.id,
                title=rubric.title,
                description=rubric.description,
                display_order=rubric.display_order,
                max_score=max((level.max_score for level in rubric.levels), default=0.0),
                awarded_score=saved.awarded_score if saved else None,
                feedback=saved.feedback if saved else None,
            ))

        rubric_ids = set(rubrics_by_id)
        if result:
            items.extend(
                InterviewResultItemView(
                    ref_id=item.ref_id,
                    awarded_score=item.awarded_score,
                    feedback=item.feedback,
                )
                for item in result.items
                if item.ref_id not in rubric_ids
            )

        patient = await resolve_patient(station, self.patient_helper) if station else None
        avatar = await resolve_asset(station, patient.avt_id, self.media_helper) if patient and patient.avt_id else None

        return InterviewResultView(
            attempt_id=attempt.id,
            station_id=attempt.station_id,
            index=attempt.index,
            attempt_status=attempt.status,
            graded_at=result.graded_at if result else None,
            station_title=station.title if station else None,
            status=result.status if result else None,
            awarded_score=result.awarded_score if result else None,
            max_score=result.max_score if result else (station.max_score if station else None),
            feedback=result.feedback if result else None,
            instruction=station.instruction if station else None,
            patient_profile=PatientProfileResultView(
                id=patient.id,
                name=patient.name,
                age=patient.age,
                gender=patient.gender,
                patient_group=patient.patient_group,
                description=patient.description,
                avt_id=patient.avt_id,
            ) if patient else None,
            patient_avatar=self._media_view(avatar),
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

    @staticmethod
    def _rubric_max_score(rubrics) -> float:
        return sum(max((level.max_score for level in rubric.levels), default=0.0) for rubric in rubrics)

    async def _check_bank(self, station_bank_id: PydanticObjectId, *, allow_unmapped: bool = False) -> None:
        bank = await self.bank_helper.get_by_id(station_bank_id)
        if not bank:
            raise HTTPException(status_code=404, detail="Station bank not found")
        await StationBankService.check_bank_specialty(bank, allow_unmapped=allow_unmapped)

    async def _check_patient(self, patient_profile_id: PydanticObjectId) -> None:
        patient = await self.patient_helper.get_by_id(patient_profile_id)
        if not patient:
            raise HTTPException(status_code=400, detail="patient_profile_id not found")

    async def _get_or_404(self, station_id: PydanticObjectId) -> InterviewStation:
        station = await self.helper.get_by_id(station_id)
        if not station or station.status == RecordStatus.DELETED:
            raise HTTPException(status_code=404, detail="Interview station not found")
        return station
