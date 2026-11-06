from typing import Any, Dict

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import MediaAssetHelper, PatientProfileHelper
from models.enums import MediaType
from models.patient_profile import PatientProfile
from schemas.patient_profile import PatientProfileCreate, PatientProfilePut


class PatientProfileService:
    def __init__(self):
        self.helper = PatientProfileHelper()
        self.media_helper = MediaAssetHelper()

    async def create(self, payload: PatientProfileCreate) -> PatientProfile:
        await self._check_avatar(payload.avt_id)
        return await self.helper.create(PatientProfile(**payload.model_dump()))

    async def update(self, profile_id: PydanticObjectId, payload: PatientProfilePut) -> PatientProfile:
        await self._get_or_404(profile_id)
        await self._check_avatar(payload.avt_id)
        return await self.helper.update(profile_id, payload)

    async def get_detail(self, profile_id: PydanticObjectId) -> PatientProfile:
        return await self._get_or_404(profile_id)

    async def list_profiles(self, search_text: str = "", page: int = 1, page_size: int = 20) -> Dict[str, Any]:
        return await self.helper.search(search_text, ["name"], {}, page, page_size)

    async def _get_or_404(self, profile_id: PydanticObjectId) -> PatientProfile:
        profile = await self.helper.get_by_id(profile_id)
        if not profile:
            raise HTTPException(status_code=404, detail="Patient profile not found")
        return profile

    async def _check_avatar(self, avatar_id: PydanticObjectId | None) -> None:
        if not avatar_id:
            return
        avatar = await self.media_helper.get_by_id(avatar_id)
        if not avatar or avatar.media_type != MediaType.IMAGE:
            raise HTTPException(status_code=400, detail="avt_id must reference an image")
