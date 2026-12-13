"""Canonical station classification; the shared specialties catalogue is read-only."""
from fastapi import HTTPException

from models.specialty import Specialty


async def require_specialty(code):
    specialty = await Specialty.find_one({"code": code}) if code else None
    if not specialty:
        raise HTTPException(status_code=422, detail={
            "code": "BAD_SPECIALTY", "message_vi": "Chọn chuyên ngành hợp lệ cho trạm.",
            "issues": [{"path": "specialty_code", "message_vi": "Mã chuyên ngành không tồn tại trong danh mục."}],
        })
    return specialty
