from typing import Optional

from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field

from models.enums import Gender


class PatientProfileCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    name: str = Field(min_length=1)
    age: int = Field(ge=0, le=130)
    gender: Gender
    patient_group: Optional[str] = None
    avt_id: Optional[PydanticObjectId] = None
    description: Optional[str] = None

    chief_complaint: Optional[str] = None
    history_of_present_illness: Optional[str] = None
    personal_history: Optional[str] = None
    social_history: Optional[str] = None
    family_history: Optional[str] = None
    review_of_systems: Optional[str] = None
    diagnosis: Optional[str] = None


class PatientProfilePut(PatientProfileCreate):
    pass
