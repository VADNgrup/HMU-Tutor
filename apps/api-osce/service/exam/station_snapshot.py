"""Trusted snapshots and resolution for new attempts; legacy remains source-based."""
import hashlib
import json
from datetime import datetime

from fastapi import HTTPException
from models.enums import StationType
from models.media_asset import MediaAsset
from models.patient_profile import PatientProfile
from models.rubric import Rubric
from models.specialty import Specialty
from models.station_bank import StationBank
from models.station_attempt import StationContentSnapshot
from service.station_library_service import StationLibraryService


class SourceChanged(Exception):
    pass


class StationSnapshotService:
    def __init__(self):
        self.catalog = StationLibraryService()

    async def capture(self, kind, station_id, specialty_code, time_limit):
        kind = StationType(kind)
        station = await self.catalog.STATION_MODELS[kind].get(station_id)
        bank = await StationBank.get(station.station_bank_id) if station else None
        if not station or not bank or bank.specialty_code != specialty_code:
            raise SourceChanged()
        if station.status != "ACTIVE":
            raise SourceChanged()
        patients, rubrics = {}, {}
        payload = {"station_type": kind, "station": station}
        if kind == StationType.PATIENT_INTERVIEW:
            patient = await PatientProfile.get(station.patient_profile_id)
            criteria = await Rubric.find({"station_id": station.id}).sort([("display_order", 1), ("_id", 1)]).to_list()
            if not patient:
                raise SourceChanged()
            patients[patient.id] = patient
            rubrics[station.id] = criteria
            payload.update(patient=patient, rubrics=criteria)
        refs = self.catalog._asset_refs(kind, station, patients)
        if kind == StationType.CLINICAL_3D:
            refs.update(tool.model_asset_id for tool in station.tools if tool.model_asset_id)
        assets = await MediaAsset.find({"_id": {"$in": list(refs)}}).sort("_id").to_list() if refs else []
        specialty = await Specialty.find_one({"code": specialty_code})
        # Validate the SAME dependency objects that go into this snapshot.
        item = self.catalog._catalog_item(kind, station, {bank.id: bank}, {specialty_code: specialty} if specialty else {}, patients, rubrics, {asset.id: asset for asset in assets})
        if not item["ready_for_exam"] or len(assets) != len(refs):
            raise SourceChanged()
        source_time_limit = station.time_limit
        station.time_limit = time_limit
        snapshot = StationContentSnapshot(station_type=kind, source_station_id=station.id, source_bank_id=bank.id,
            specialty_code=specialty_code, source_time_limit=source_time_limit, content_hash="", captured_at=datetime.utcnow(), assets=assets, payload=payload)
        content = snapshot.model_dump(mode="json", by_alias=True, exclude={"captured_at", "content_hash"})
        snapshot.content_hash = hashlib.sha256(json.dumps(content, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()).hexdigest()
        return snapshot, item["max_score"]

    async def unchanged(self, attempt):
        snap = attempt.content_snapshot
        try:
            current, maximum = await self.capture(attempt.station_type, attempt.station_id, snap.specialty_code, attempt.time_limit)
        except SourceChanged:
            return False
        return current.content_hash == snap.content_hash and maximum == attempt.max_score_snapshot


async def resolve_station(attempt, handler):
    snap = attempt.content_snapshot
    if snap is None:
        return await handler.get_station(attempt.station_id)
    if snap.station_type != attempt.station_type or snap.source_station_id != attempt.station_id or snap.payload.station_type != attempt.station_type:
        raise HTTPException(status_code=503, detail="Nội dung trạm đã lưu không hợp lệ.")
    station = snap.payload.station.model_copy(deep=True)
    object.__setattr__(station, "_osce_snapshot", snap)
    return station


async def resolve_patient(station, helper):
    snap = getattr(station, "_osce_snapshot", None)
    return snap.payload.patient.model_copy(deep=True) if snap else await helper.get_by_id(station.patient_profile_id)


async def resolve_rubrics(station, helper):
    snap = getattr(station, "_osce_snapshot", None)
    return [row.model_copy(deep=True) for row in snap.payload.rubrics] if snap else await helper.list_by_station(station.id)


async def resolve_asset(station, asset_id, helper):
    snap = getattr(station, "_osce_snapshot", None)
    if snap:
        return next((asset.model_copy(deep=True) for asset in snap.assets if asset.id == asset_id), None)
    return await helper.get_by_id(asset_id)
