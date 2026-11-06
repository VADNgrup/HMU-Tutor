from datetime import datetime, timezone
from typing import Annotated, Optional

from beanie import Document, Indexed
from pydantic import EmailStr, Field

from models.enums import UserRole


class User(Document):
    code: Optional[str] = None
    email: Annotated[str, Indexed(unique=True)]
    full_name: str
    role: UserRole = UserRole.STUDENT

    username: Optional[str] = None
    password: Optional[str] = None

    google_sub: Annotated[str, Indexed(unique=True)]
    avatar_url: Optional[str] = None
    is_active: bool = True
    specialty_code: Optional[str] = None

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: Optional[datetime] = None

    class Settings:
        name = "users"
