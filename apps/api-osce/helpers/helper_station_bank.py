from typing import Any, Dict, List, Optional

from ._mongo_base import BeanieBaseHelper
from models.station_bank import StationBank
from models.enums import StationType


class StationBankHelper(BeanieBaseHelper[StationBank]):
    SEARCH_FIELDS = ["title", "specialty", "subject"]

    def __init__(self):
        super().__init__(StationBank)

    async def find_ids(
        self, specialty: str, subject: Optional[str], type: StationType
    ) -> List:
        spec_variants = [specialty]
        if specialty in ("Ngoại khoa", "Ngoai khoa"):
            spec_variants = ["Ngoại khoa", "Ngoai khoa"]
        elif specialty in ("Nội khoa", "Noi khoa"):
            spec_variants = ["Nội khoa", "Noi khoa"]

        filter_dict: Dict[str, Any] = {"specialty": {"$in": spec_variants}, "type": type}
        if subject is not None:
            sub_variants = [subject]
            if subject in ("Thu thuật lâm sàng", "Thu thuat lam sang"):
                sub_variants = ["Thu thuật lâm sàng", "Thu thuat lam sang"]
            filter_dict["subject"] = {"$in": sub_variants}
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
    ) -> Dict[str, Any]:
        filter_dict: Dict[str, Any] = {}
        if type is not None:
            filter_dict["type"] = type
        if specialty is not None:
            filter_dict["specialty"] = specialty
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
