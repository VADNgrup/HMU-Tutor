import uuid

from beanie import Document, PydanticObjectId
from pydantic import BaseModel, Field
from typing import List, Optional

class Rubric(BaseModel):
    rubric_id: PydanticObjectId = Field(alias="_id", default_factory=PydanticObjectId)
    description: str
    max_score: int

class Question(BaseModel):
    question_id: PydanticObjectId = Field(alias="_id", default_factory=PydanticObjectId)
    question_content: str
    expected_ans: Optional[str] = None
    rubrics: List[Rubric]

class PresentedFinding(BaseModel):
    section_id: PydanticObjectId = Field(alias="_id", default_factory=PydanticObjectId)
    type: str
    title: str
    content: str

class Station(Document):
    patient_info_id: Optional[PydanticObjectId] = None
    name: Optional[str] = None
    type: str
    presented_findings: Optional[List[PresentedFinding]] = None
    questions: List[Question]
    time: int

    class Settings:
        name = "OSCE_Stations"
