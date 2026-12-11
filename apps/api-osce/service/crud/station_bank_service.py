from datetime import datetime
from typing import Any, Dict, Optional

from beanie import PydanticObjectId
from fastapi import HTTPException

from helpers import StationBankHelper
from models.enums import RecordStatus, StationType
from models.station_bank import StationBank
from models.specialty import Specialty
from models.theory_station import TheoryStation
from models.video_checkpoint_station import VideoCheckpointStation
from models.interview_station import InterviewStation
from models.clinical_3d_station import Clinical3DStation
from schemas.station_bank import StationBankCreate, StationBankUpdate


class StationBankService:
    def __init__(self):
        self.helper = StationBankHelper()

    @staticmethod
    async def resolve_specialty(code: str) -> Specialty:
        specialty = await Specialty.find_one({"code": code})
        if not specialty:
            raise HTTPException(status_code=422, detail={
                "code": "BAD_SPECIALTY",
                "message_vi": "Mã chuyên ngành không tồn tại trong danh mục.",
                "issues": [{"path": "specialty_code", "message_vi": "Chọn chuyên ngành hợp lệ."}],
            })
        return specialty

    @staticmethod
    async def check_bank_specialty(bank: StationBank, *, allow_unmapped: bool = False) -> Optional[Specialty]:
        """New content requires a canonical code; unchanged legacy content remains editable."""
        if bank.specialty_code:
            return await StationBankService.resolve_specialty(bank.specialty_code)
        if allow_unmapped:
            return None
        raise HTTPException(status_code=422, detail={
            "code": "UNMAPPED_BANK",
            "message_vi": "Kho chưa được gán chuyên ngành. Hãy cập nhật kho trước khi thêm trạm.",
            "issues": [{"path": "station_bank_id", "message_vi": "Kho cần chuyên ngành hợp lệ."}],
        })

    async def list_specialties(self):
        return await Specialty.find_all().sort("major_specialty", "name").to_list()

    @staticmethod
    def _view(bank: StationBank, specialty: Optional[Specialty]) -> Dict[str, Any]:
        view = bank.model_dump(mode="json", by_alias=True)
        view.update(
            id=str(bank.id),
            specialty_name=specialty.name if specialty else None,
            major_specialty=specialty.major_specialty if specialty else None,
            mapped=specialty is not None,
        )
        return view

    async def _views(self, banks):
        codes = {bank.specialty_code for bank in banks if bank.specialty_code}
        specialties = await Specialty.find({"code": {"$in": list(codes)}}).to_list() if codes else []
        by_code = {specialty.code: specialty for specialty in specialties}
        return [self._view(bank, by_code.get(bank.specialty_code)) for bank in banks]

    async def create(self, payload: StationBankCreate, current_user_id: Optional[PydanticObjectId] = None) -> Dict[str, Any]:
        specialty = await self.resolve_specialty(payload.specialty_code)
        bank = StationBank(**payload.model_dump(), specialty=specialty.name, created_by=current_user_id)
        bank = await self.helper.create(bank)
        return self._view(bank, specialty)

    async def update(self, bank_id: PydanticObjectId, payload: StationBankUpdate) -> Dict[str, Any]:
        bank = await self._get_or_404(bank_id)
        changes = payload.model_dump(exclude_unset=True)
        if "specialty_code" in changes:
            await self.resolve_specialty(changes["specialty_code"])
        affected = []
        if "specialty_code" in changes and changes["specialty_code"] != bank.specialty_code:
            affected = await self._affected_exams(bank.id)
        if changes:
            changes["updated_at"] = datetime.utcnow()
            bank = await self.helper.update(bank.id, changes)
        view = (await self._views([bank]))[0]
        view["affected_exam_ids"] = affected
        return view

    async def get_detail(self, bank_id: PydanticObjectId) -> Dict[str, Any]:
        return (await self._views([await self._get_or_404(bank_id)]))[0]

    async def delete(self, bank_id: PydanticObjectId) -> Dict[str, bool]:
        bank = await self._get_or_404(bank_id)
        # Include deleted records: historical stations must keep their bank.
        for model in (TheoryStation, InterviewStation, VideoCheckpointStation, Clinical3DStation):
            station = await model.get_motor_collection().find_one(
                {"station_bank_id": bank.id}, {"_id": 1}
            )
            if station:
                raise HTTPException(status_code=409, detail={
                    "code": "BANK_NOT_EMPTY",
                    "message_vi": "Không thể xóa kho còn trạm hoặc bản ghi trạm được giữ cho lịch sử. Chỉ có thể xóa kho rỗng.",
                })
        collection = StationBank.get_motor_collection().database["OSCE_exams"]
        exam = await collection.find_one({
            "status": {"$ne": RecordStatus.DELETED.value},
            "$or": [{f"{version}.positions.bank_ids": bank.id} for version in ("draft", "published")],
        }, {"_id": 1})
        if exam:
            raise HTTPException(status_code=409, detail={
                "code": "BANK_IN_USE",
                "message_vi": "Không thể xóa kho đang được đề thi sử dụng. Hãy bỏ kho khỏi bản nháp và bản phát hành của đề trước.",
            })
        if not await self.helper.delete(bank.id):
            raise HTTPException(status_code=404, detail="Kho không còn tồn tại.")
        return {"deleted": True}

    async def list_banks(
        self,
        search_text: str = "",
        type: Optional[StationType] = None,
        specialty: Optional[str] = None,
        subject: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
        specialty_code: Optional[str] = None,
    ) -> Dict[str, Any]:
        result = await self.helper.list_banks(
            search_text=search_text,
            type=type,
            specialty=specialty,
            subject=subject,
            page=page,
            page_size=page_size,
            specialty_code=specialty_code,
        )
        result["data"] = await self._views(result["data"])
        return result

    async def _affected_exams(self, bank_id: PydanticObjectId):
        # Raw reads also work before the exam model is introduced in phase 3.
        conditions = [{f"{version}.positions.bank_ids": bank_id} for version in ("draft", "published")]
        for station_type, model in (
            (StationType.THEORY, TheoryStation),
            (StationType.PATIENT_INTERVIEW, InterviewStation),
            (StationType.VIDEO_CHECKPOINT, VideoCheckpointStation),
            (StationType.CLINICAL_3D, Clinical3DStation),
        ):
            rows = await model.get_motor_collection().find({"station_bank_id": bank_id}, {"_id": 1}).to_list(None)
            if rows:
                for version in ("draft", "published"):
                    conditions.append({f"{version}.positions": {"$elemMatch": {
                        "station_type": station_type.value, "station_id": {"$in": [row["_id"] for row in rows]},
                    }}})
        collection = StationBank.get_motor_collection().database["OSCE_exams"]
        rows = await collection.find({"status": {"$ne": RecordStatus.DELETED.value}, "$or": conditions}, {"_id": 1}).to_list(None)
        return sorted(str(row["_id"]) for row in rows)

    async def get_config_options(self) -> Dict[str, Any]:
        banks = await StationBank.find_all().to_list()

        counts_by_bank = {}
        for model in [TheoryStation, VideoCheckpointStation, InterviewStation, Clinical3DStation]:
            pipeline = [
                {"$match": {"status": RecordStatus.ACTIVE}},
                {"$group": {"_id": "$station_bank_id", "count": {"$sum": 1}}},
            ]
            agg_results = await model.get_motor_collection().aggregate(pipeline).to_list(1000)
            for item in agg_results:
                bank_id = item.get("_id")
                if bank_id:
                    counts_by_bank[(str(bank_id), model)] = item.get("count", 0)

        result: Dict[str, Any] = {}
        models_by_type = {
            StationType.THEORY: TheoryStation,
            StationType.PATIENT_INTERVIEW: InterviewStation,
            StationType.VIDEO_CHECKPOINT: VideoCheckpointStation,
            StationType.CLINICAL_3D: Clinical3DStation,
        }
        for b in banks:
            if b.type is None:
                continue  # Mixed banks are used by the new exam flow, not the legacy selector.
            st_type = b.type.value if hasattr(b.type, "value") else str(b.type)
            spec = b.specialty
            subj = b.subject or ""

            if not st_type or not spec:
                continue

            bank_count = counts_by_bank.get((str(b.id), models_by_type[b.type]), 0)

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
