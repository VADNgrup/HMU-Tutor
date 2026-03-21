from .schemas import BaseDocument
from pydantic import BaseModel, Field
from typing import List, Optional
from beanie import PydanticObjectId
from bson import ObjectId

class PatientProfileSchema(BaseDocument):
    version: Optional[str] = None
    name: str
    age: int
    gender: str
    avt_url: Optional[str] = None
    voice_id: Optional[str] = None
    description: Optional[str] = None
    stationIds: List[PydanticObjectId] = []

    class Config:
        populate_by_name = True
        arbitrary_types_allowed = True
        json_encoders = {
            ObjectId: str,
            PydanticObjectId: str,
        }

class GenerateStationV2Request(BaseModel):
    mode: str = Field(..., description="'bank' or 'ai'")
    type: str = Field(..., description="'random' or 'custom'")
    # Custom fields
    patientGroup: Optional[str] = None
    gender: Optional[str] = None
    ageRange: Optional[str] = None
    language: Optional[str] = 'vi'
