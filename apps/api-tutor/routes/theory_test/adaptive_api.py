from fastapi import APIRouter, Depends
from core.dependencies import get_current_user
from core.kafka import kafka_producer
from models.user import User
from schemas.theory_test.adaptive import (
    AdaptiveStartRequest, AdaptiveAnswerRequest, AdaptiveSessionResponse,
)
from services.theory_test import adaptive_service as service
from services.theory_test.errors import TheoryError
from .common import theory_http_error

router = APIRouter(prefix="/api/v1/adaptive-mcq/sessions", tags=["Adaptive MCQ"])


@router.post("", response_model=AdaptiveSessionResponse)
async def start(request: AdaptiveStartRequest, user: User = Depends(get_current_user)):
    try:
        return service.public_session(await service.start(request, str(user.id)))
    except TheoryError as error:
        raise theory_http_error(error) from error


@router.get("/{session_id}", response_model=AdaptiveSessionResponse)
async def get_session(session_id: str, user: User = Depends(get_current_user)):
    try:
        return service.public_session(await service.get_session(session_id, str(user.id)))
    except TheoryError as error:
        raise theory_http_error(error) from error


@router.post("/{session_id}/answers", response_model=AdaptiveSessionResponse)
async def answer(session_id: str, request: AdaptiveAnswerRequest,
                 user: User = Depends(get_current_user)):
    try:
        updated_session = await service.answer(session_id, str(user.id), request)
        if getattr(updated_session, "status", None) == "SUBMITTED":
            await kafka_producer.send_event(
                "hmu.exam.theory.submitted",
                {
                    "session_id": str(updated_session.id),
                    "user_id": str(user.id),
                    "is_adaptive": True,
                },
            )
        return service.public_session(updated_session)
    except TheoryError as error:
        raise theory_http_error(error) from error
