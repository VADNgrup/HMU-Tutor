import enum
from datetime import datetime, timezone
from beanie import Document, Indexed
from pydantic import Field
from typing import Annotated

class UserRole(str, enum.Enum):
    SYSTEM_ADMIN = "SYSTEM_ADMIN"
    TEACHER = "TEACHER"
    RESIDENT = "RESIDENT"
    STUDENT = "STUDENT"

class User(Document):
    code: str | None = None
    username: str | None = None
    password_hash: str | None = None
    email: Annotated[str, Indexed(unique=True)]
    full_name: str
    role: UserRole = UserRole.RESIDENT
    google_sub: Annotated[str, Indexed(unique=True)]
    avatar_url: str | None = None
    is_active: bool = True
    specialty_code: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime | None = None

    @property
    def has_password(self) -> bool:
        return bool(self.password_hash)

    class Settings:
        name = "users"
