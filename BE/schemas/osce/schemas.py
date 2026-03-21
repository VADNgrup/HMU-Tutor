from typing import Optional, Any, List
from pydantic import BaseModel, Field, EmailStr
from datetime import datetime
from bson import ObjectId
from abc import ABC


class BaseDocument(BaseModel, ABC):
    id: Optional[Any] = Field(default=None, alias="_id")
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True
        arbitrary_types_allowed = True
        json_encoders = {
            ObjectId: str,
            datetime: lambda v: v.isoformat(),
        }

    def model_dump(self, **kwargs):
        kwargs.setdefault("by_alias", True)
        kwargs.setdefault("exclude_none", True)
        data = super().model_dump(**kwargs)
        data = self._serialize_objectids(data)
        return data

    def _serialize_objectids(self, data):
        if isinstance(data, dict):
            return {k: self._serialize_objectids(v) for k, v in data.items()}
        elif isinstance(data, list):
            return [self._serialize_objectids(v) for v in data]
        elif isinstance(data, ObjectId):
            return str(data)
        return data


class User(BaseDocument):
    name: str = "Unnamed"
    username: str
    password: str
    email: Optional[str] = None
    role: str = "user"

    class Config:
        populate_by_name = True
        arbitrary_types_allowed = True
        json_encoders = {
            ObjectId: str,
            datetime: lambda v: v.isoformat(),
        }

