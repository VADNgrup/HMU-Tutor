from fastapi import APIRouter, HTTPException, Body, Depends
from passlib.context import CryptContext
from auth.jwt_handler import sign_jwt, decode_jwt
from auth.jwt_bearer import JWTBearer
from beanie import PydanticObjectId
from typing import List

from helpers.osce.helper_patientinfo import PatientHelper
from helpers.osce.helper_station import StationHelper

from models.osce.patient_info import PatientInfo
from models.osce.station import Station
from schemas.osce.patient_info import PatientInfoCreate, PatientInfoResponse, PatientInfoUpdate, PatientInfoDetailResponse
from schemas.osce.station import StationResponse, StationCreate, StationUpdate

router = APIRouter()
patient_helper = PatientHelper()
station_helper = StationHelper()

@router.post("/patients", response_model=PatientInfoResponse, dependencies=[Depends(JWTBearer())])
async def create_patient_info(patient_data: PatientInfoCreate = Body(...)):
    new_patient = PatientInfo(**patient_data.model_dump())
    created_patient = await patient_helper.create(new_patient)
    return created_patient

@router.get("/patients", response_model=List[PatientInfoResponse], dependencies=[Depends(JWTBearer())])
async def get_all_patient_info():
    patients = await patient_helper.get_all()
    return patients

@router.get("/patients/{id}", response_model=PatientInfoDetailResponse, dependencies=[Depends(JWTBearer())])
async def get_patient_info(id: PydanticObjectId):
    patient = await patient_helper.get_by_id(id)
    if not patient:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin bệnh nhân")
    return patient

@router.put("/patients/{id}", response_model=PatientInfo, dependencies=[Depends(JWTBearer())])
async def update_patient_info(id: PydanticObjectId, patient_data: PatientInfoUpdate = Body(...)):
    patient = await patient_helper.update(id, patient_data)
    if not patient:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin bệnh nhân")
    return patient

@router.delete("/patients/{id}", dependencies=[Depends(JWTBearer())])
async def delete_patient_info(id: PydanticObjectId):
    patient = await patient_helper.get_by_id(id)
    if not patient:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin bệnh nhân")
    
    is_deleted = await patient_helper.delete(id)
    if is_deleted == False:
        raise HTTPException(status_code=404, detail="Xóa thông tin bệnh nhân không thành công")
        
    return {"detail": "Thông tin bệnh nhân đã được xóa"}

@router.patch("/patients/{id}/station-order", dependencies=[Depends(JWTBearer())])
async def update_stations_orrder(patient_id: PydanticObjectId, new_order: List[PydanticObjectId]):
    updated_patient = await patient_helper.update_stations_order(patient_id, new_order)
    return updated_patient
    

#======= Station by patient info =======
@router.post("/patients/{id}/station/", response_model=StationResponse, dependencies=[Depends(JWTBearer())])
async def create_patient_station(patient_id: PydanticObjectId, station_data: StationCreate = Body(...)):
    patient = await patient_helper.get_by_id(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin bệnh nhân")
    
    new_station = Station(patient_id=patient.id, **station_data.model_dump())
    created_station = await station_helper.create(new_station)
    return created_station

@router.get("/patients/{id}/station/{station_id}", response_model=StationResponse, dependencies=[Depends(JWTBearer())])
async def get_station(patient_id: PydanticObjectId, station_id:PydanticObjectId):
    patient = await patient_helper.get_by_id(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin bệnh nhân")
    
    station = await station_helper.get_by_id(station_id)
    if not station:
        raise HTTPException(status_code=404,detail="Không tìm thấy trạm")
    return station

@router.put("/patients/{id}/station/{station_id}", response_model=Station, dependencies=[Depends(JWTBearer())])
async def update_patient_station(patient_id: PydanticObjectId, station_id: PydanticObjectId, station_data: StationUpdate = Body(...)):
    patient = await patient_helper.get_by_id(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin bệnh nhân")
    
    station = await station_helper.get_by_id(station_id)
    if not station or station.patient_info_id != patient_id:
        raise HTTPException(status_code=404, detail="Không tìm thấy trạm cho bệnh nhân này")
    
    station = await station_helper.update(patient_id, station_id, station_data)
    #station = await update_station(patient_id, station_id, station_data)
    return station

@router.delete("/patients/{id}/station/{station_id}", dependencies=[Depends(JWTBearer())])
async def delete_patient_station(patient_id: PydanticObjectId, station_id: PydanticObjectId):
    patient = await patient_helper.get_by_id(patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Không tìm thấy thông tin bệnh nhân")
    
    station = await station_helper.get_by_id(station_id)
    if not station or station.patient_info_id != patient_id:
        raise HTTPException(status_code=404, detail="Không tìm thấy trạm cho bệnh nhân này")
    
    await station_helper.delete(station_id)
    return {"detail": "Trạm đã được xóa"}