from beanie import Document, PydanticObjectId
from typing import List, Optional

class PatientInfo(Document):
    version: str
    name: str
    age: int
    gender: str
    patient_group: str
    language: str
    avt_url: str
    voice_id: str
    description: str
    stationIds: Optional[List[PydanticObjectId]] = []

    class Settings:
        name = "OSCE_Patient_infos"

