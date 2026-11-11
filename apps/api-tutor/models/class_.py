from datetime import datetime, timezone
from beanie import Document, PydanticObjectId
from pydantic import Field, BaseModel
import enum

class ClassRole(str, enum.Enum):
    TEACHER = "TEACHER"
    RESIDENT = "RESIDENT"
    STUDENT = "STUDENT"

class ClassMember(BaseModel):
    user_id: PydanticObjectId
    user_email: str
    user_full_name: str
    class_role: ClassRole = ClassRole.RESIDENT
    joined_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Class(Document):
    name: str
    academic_year: str
    specialty_code: str | None = None
    is_active: bool = True
    members: list[ClassMember] = Field(default_factory=list)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    @property
    def members_count(self) -> int:
        return len(self.members)

    class Settings:
        name = "classes"
