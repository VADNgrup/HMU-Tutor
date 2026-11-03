from datetime import datetime
from typing import Optional

import pymongo
from beanie import Document
from pydantic import EmailStr, Field

from models.enums import UserRole


class User(Document):
    code: Optional[str] = None
    email: EmailStr
    full_name: str
    role: UserRole

    username: Optional[str] = None
    password: Optional[str] = None

    google_sub: Optional[str] = None
    avatar_url: Optional[str] = None
    is_active: bool = True
    specialty_code: Optional[str] = None

    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "Users"
        indexes = [
            pymongo.IndexModel([("email", 1)], unique=True),
            pymongo.IndexModel(
                [("code", 1)], unique=True, partialFilterExpression={"code": {"$exists": True}}
            ),
            pymongo.IndexModel(
                [("google_sub", 1)], unique=True, partialFilterExpression={"google_sub": {"$exists": True}}
            ),
            pymongo.IndexModel(
                [("username", 1)], unique=True, partialFilterExpression={"username": {"$exists": True}}
            ),
        ]
