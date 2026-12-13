from beanie import Document, Indexed
from typing import Annotated


class Specialty(Document):
    name: str
    code: Annotated[str, Indexed(unique=True)]
    major_specialty: str

    class Settings:
        name = "specialties"
