from typing import Literal, Optional

from beanie import PydanticObjectId
from pydantic import BaseModel, ConfigDict, Field, model_validator

from models.enums import MediaType


class MediaAssetRegister(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    object_key: str = Field(min_length=1)
    media_type: MediaType
    original_filename: str = Field(min_length=1)
    mime_type: str = Field(min_length=1)
    size_bytes: int = Field(gt=0)

    @model_validator(mode="after")
    def validate_mime_type(self):
        expected_prefix = {
            MediaType.IMAGE: "image/",
            MediaType.AUDIO: "audio/",
            MediaType.VIDEO: "video/",
        }.get(self.media_type)
        if expected_prefix and not self.mime_type.lower().startswith(expected_prefix):
            raise ValueError(f"mime_type must start with {expected_prefix}")
        return self


class PresignedUploadUrlRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    original_filename: str = Field(min_length=1)
    media_type: MediaType
    category: Literal["patient_avatar", "station_resource", "session_audio"]
    session_id: Optional[PydanticObjectId] = None
    attempt_id: Optional[PydanticObjectId] = None

    @model_validator(mode="after")
    def validate_media_type(self):
        if self.category == "session_audio" and self.media_type != MediaType.AUDIO:
            raise ValueError("session_audio requires AUDIO media_type")
        if self.category == "session_audio" and (not self.session_id or not self.attempt_id):
            raise ValueError("session_audio requires session_id and attempt_id")
        if self.category == "patient_avatar" and self.media_type != MediaType.IMAGE:
            raise ValueError("patient_avatar requires IMAGE media_type")
        if self.category != "session_audio" and (self.session_id or self.attempt_id):
            raise ValueError("session_id and attempt_id are only valid for session_audio")
        return self


class MediaAssetView(BaseModel):
    id: PydanticObjectId
    media_type: MediaType
    mime_type: str
    original_filename: str
    size_bytes: int
