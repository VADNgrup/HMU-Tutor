from typing import Any, Dict, Optional

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import StationBankHelper
from models.enums import StationType
from models.station_bank import StationBank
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

    async def _get_or_404(self, bank_id: PydanticObjectId) -> StationBank:
        bank = await self.helper.get_by_id(bank_id)
        if not bank:
            raise HTTPException(status_code=404, detail="Station bank not found")
        return bank
