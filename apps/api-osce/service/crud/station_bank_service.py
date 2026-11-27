from typing import Any, Dict, Optional, List

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import StationBankHelper
from models.enums import RecordStatus, StationType
from models.station_bank import StationBank
from models.theory_station import TheoryStation
from models.video_checkpoint_station import VideoCheckpointStation
from models.interview_station import InterviewStation
from models.clinical_3d_station import Clinical3DStation
from schemas.station_bank import StationBankCreate, StationBankUpdate


class StationBankService:
    def __init__(self):
        self.helper = StationBankHelper()

    async def create(self, payload: StationBankCreate, current_user_id: Optional[PydanticObjectId] = None) -> StationBank:
        bank = StationBank(**payload.model_dump(), created_by=current_user_id)
        return await self.helper.create(bank)

    async def update(self, bank_id: PydanticObjectId, payload: StationBankUpdate) -> StationBank:
        bank = await self._get_or_404(bank_id)
        return await self.helper.update(bank.id, payload)

    async def get_detail(self, bank_id: PydanticObjectId) -> StationBank:
        return await self._get_or_404(bank_id)

    async def list_banks(
        self,
        search_text: str = "",
        type: Optional[StationType] = None,
        specialty: Optional[str] = None,
        subject: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Dict[str, Any]:
        return await self.helper.list_banks(
            search_text=search_text,
            type=type,
            specialty=specialty,
            subject=subject,
            page=page,
            page_size=page_size,
        )

    async def get_config_options(self) -> Dict[str, Any]:
        banks = await StationBank.find_all().to_list()

        counts_by_bank: Dict[str, int] = {}
        for model in [TheoryStation, VideoCheckpointStation, InterviewStation, Clinical3DStation]:
            pipeline = [
                {"$match": {"status": RecordStatus.ACTIVE}},
                {"$group": {"_id": "$station_bank_id", "count": {"$sum": 1}}},
            ]
            agg_results = await model.get_motor_collection().aggregate(pipeline).to_list(1000)
            for item in agg_results:
                bank_id = item.get("_id")
                if bank_id:
                    counts_by_bank[str(bank_id)] = item.get("count", 0)

        result: Dict[str, Any] = {}
        for b in banks:
            st_type = b.type.value if hasattr(b.type, "value") else str(b.type)
            spec = b.specialty
            subj = b.subject or ""

            if not st_type or not spec:
                continue

            bank_count = counts_by_bank.get(str(b.id), 0)

            if st_type not in result:
                result[st_type] = {
                    "specialties": [],
                    "subjectsBySpecialty": {},
                    "counts": {},
                    "maxCount": 0,
                }

            if spec not in result[st_type]["specialties"]:
                result[st_type]["specialties"].append(spec)
                result[st_type]["subjectsBySpecialty"][spec] = []

            if subj and subj not in result[st_type]["subjectsBySpecialty"][spec]:
                result[st_type]["subjectsBySpecialty"][spec].append(subj)

            key = f"{spec}|{subj}"
            result[st_type]["counts"][key] = result[st_type]["counts"].get(key, 0) + bank_count
            if result[st_type]["counts"][key] > result[st_type]["maxCount"]:
                result[st_type]["maxCount"] = result[st_type]["counts"][key]

        return result

    async def _get_or_404(self, bank_id: PydanticObjectId) -> StationBank:
        bank = await self.helper.get_by_id(bank_id)
        if not bank:
            raise HTTPException(status_code=404, detail="Station bank not found")
        return bank
