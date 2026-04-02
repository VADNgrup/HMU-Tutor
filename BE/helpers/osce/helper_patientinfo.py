import random
from typing import Any, Counter, Dict, List, Optional, Union
from beanie import PydanticObjectId
from fastapi import HTTPException

from models.osce.patient_info import PatientInfo
from models.osce.station import Station
from helpers._mongo_base import BeanieBaseHelper

class PatientHelper(BeanieBaseHelper[PatientInfo]):
    def __init__(self):
        super().__init__(PatientInfo)

    async def get_patient_profile(self, request_data: dict) -> PatientInfo:
        # If type is random
        if request_data.get("type", "random") == "random":
            # Select all patients with valid id from database 
            valid_patients = await PatientInfo.find(
                    {"stationIds": {"$exists": True, "$ne": []}}
                ).to_list()
            if not valid_patients:
                raise HTTPException(status_code=404, detail="No patient profiles with stations found.")
            return random.choice(valid_patients)
        
        # If custom, we need to match based on the provided fields
        query = {}
        
        gender = request_data.get("gender")
        if gender and gender.lower() != "random":
            query["gender"] = gender

        age_range = request_data.get("ageRange")
        if age_range and age_range.lower() != "random":
            if age_range.lower() == "young":
                query["age"] = {"$lt": 35}
            elif age_range.lower() == "middle":
                query["age"] = {"$gte": 35, "$lte": 60}
            elif age_range.lower() == "elderly":
                query["age"] = {"$gt": 60}

        patient_group = request_data.get("patientGroup")
        if patient_group and patient_group.lower() != "random":
            query["patient_group"] = patient_group

        language = request_data.get("language")
        if language and language.lower() != "random":
            query["language"] = language

        patients = await PatientInfo.find(query).to_list()

        if not patients:
            raise HTTPException(status_code=404, detail="No matching profile found for the custom configuration.")
        
        return random.choice(patients)


 
    async def get_patient_info_with_stations(self, patient_info_id: PydanticObjectId) -> Optional[Dict[str, Any]]:
        patient = await self.get_by_id(patient_info_id)
        if not patient:
            return None
            
        stations = await Station.find({"patient_info_id": patient_info_id}).to_list()
        
        stations_summary = []
        for st in stations:
            stations_summary.append({
                "station_id": str(st.id), 
                "station_name": st.name
            })
            
        patient_dict = patient.model_dump(by_alias=True)
        patient_dict["id"] = str(patient.id) 
        patient_dict["stations_list"] = stations_summary 
        
        return patient_dict

    async def get_random_patient_info(self, limit: int) -> Optional[PatientInfo]:
        return await PatientInfo.aggregate([
            {"$sample": {"size": limit}}
        ]).to_list()
    

    async def update_stations_order(self, patient_id: PydanticObjectId, new_order: List[PydanticObjectId]) -> PatientInfo:
        patient = await self.get_by_id(patient_id)
        if not patient:
            raise HTTPException(status_code=404, detail="Patient not found")

        old_order = patient.stationIds or []

        #Đảm bảo số trạm k đổi
        if len(new_order) != len(old_order):
            raise HTTPException(status_code=400, detail=f"New order must have {len(old_order)} station ids")

        new_order_set = set(new_order)

        #Đảm bảo k có trạm lặp
        if len(new_order) != len(new_order_set):
            raise HTTPException(status_code=400, detail="Duplicate station ids detected")

        if new_order_set != set(old_order):
            raise HTTPException(status_code=400, detail="New order must use the exact same station ids")

        await patient.set({"stationIds": new_order})
        return patient
    
