import re
from typing import Any, Dict, List, Optional
import unicodedata

from ._mongo_base import BeanieBaseHelper
from models.station_bank import StationBank
from models.enums import StationType


class StationBankHelper(BeanieBaseHelper[StationBank]):
    SEARCH_FIELDS = ["title", "specialty", "specialty_code", "subject"]

    def __init__(self):
        super().__init__(StationBank)

    @staticmethod
    def _normalize_text(text: Optional[str]) -> str:
        if not text or not isinstance(text, str):
            return ""
        normalized = unicodedata.normalize("NFD", text)
        stripped = "".join(c for c in normalized if unicodedata.category(c) != "Mn")
        stripped = stripped.replace("đ", "d").replace("Đ", "d")
        return re.sub(r"\s+", " ", stripped).strip().lower()

    async def find_ids(
        self, specialty: str, subject: Optional[str], type: StationType
    ) -> List:
        type_val = type.value if hasattr(type, "value") else type
        collection = self.model_class.get_motor_collection()

        distinct_specialties: List[str] = await collection.distinct(
            "specialty", {"type": type_val}
        )
        target_spec_norm = self._normalize_text(specialty)
        matched_specialties = [
            s for s in distinct_specialties if self._normalize_text(s) == target_spec_norm
        ]
        if not matched_specialties:
            matched_specialties = [specialty]

        filter_dict: Dict[str, Any] = {
            "specialty": {"$in": matched_specialties},
            "type": type,
        }

        if subject is not None:
            distinct_subjects: List[str] = await collection.distinct(
                "subject",
                {"type": type_val, "specialty": {"$in": matched_specialties}},
            )
            target_subj_norm = self._normalize_text(subject)
            matched_subjects = [
                s for s in distinct_subjects if self._normalize_text(s) == target_subj_norm
            ]
            if not matched_subjects:
                matched_subjects = [subject]
            filter_dict["subject"] = {"$in": matched_subjects}

        banks = await self.get_all(filter_dict, limit=1000)
        return [b.id for b in banks]

    async def list_banks(
        self,
        search_text: str = "",
        type: Optional[StationType] = None,
        specialty: Optional[str] = None,
        subject: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
        sort: List = None,
        specialty_code: Optional[str] = None,
    ) -> Dict[str, Any]:
        filter_dict: Dict[str, Any] = {}
        if type is not None:
            filter_dict["type"] = type
        if specialty is not None:
            filter_dict["specialty"] = specialty
        if specialty_code is not None:
            filter_dict["specialty_code"] = specialty_code
        if subject is not None:
            filter_dict["subject"] = subject

        return await self.search(
            search_text=search_text,
            search_fields=self.SEARCH_FIELDS,
            filter_dict=filter_dict,
            page=page,
            page_size=page_size,
            sort=sort,
        )
