from fastapi import APIRouter, Depends, Query
from core.dependencies import get_current_user
from core.kafka import kafka_producer
from models.theory_test.session import SessionStatus, TheoryTestSession
from models.theory_test.test import TheoryTest
from models.training.knowledge_topic import TrainingKnowledgeTopic
from models.user import User
from schemas.theory_test.theory_test import (
    SaveAnswersRequest, SessionListResponse, SessionResponse,
    TestListResponse, TestSummaryResponse,
)
from services.theory_test import bank_service, session_service
from services.theory_test.errors import TheoryError
from services.class_.teacher_access import class_members, can_view_learner
from models.user import UserRole
from .common import theory_http_error

router = APIRouter(prefix="/api/v1", tags=["Theory Tests"])

@router.get("/theory-tests", response_model=TestListResponse)
async def list_tests(
    topic_code: str | None = None,
    offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    query: dict = {"is_active": True}
    if current_user.specialty_code:
        topics = await TrainingKnowledgeTopic.find({"specialty_code": current_user.specialty_code}).to_list()
        topic_codes = [topic.code for topic in topics]
        if topic_code is not None:
            topic_codes = [c for c in topic_codes if c == topic_code]
        query["topic_code"] = {"$in": topic_codes}
    elif topic_code is not None:
        query["topic_code"] = topic_code
    page = await bank_service.list_documents(TheoryTest, query, offset, limit)
    page["items"] = [bank_service.test_summary(item) for item in page["items"]]
    return page

@router.get("/theory-tests/{test_id}", response_model=TestSummaryResponse)
async def get_test(test_id: str, current_user: User = Depends(get_current_user)):
    try:
        test = await bank_service.get_document(TheoryTest, test_id)
        if not test.is_active:
            raise TheoryError("Test not found", 404)
        return bank_service.test_summary(test)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.post("/theory-tests/{test_id}/sessions", response_model=SessionResponse)
async def start_session(test_id: str, current_user: User = Depends(get_current_user)):
    try:
        return session_service.public_session(await session_service.start(test_id, str(current_user.id)))
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.get("/me/theory-test-sessions", response_model=SessionListResponse)
async def list_sessions(
    offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    page = await bank_service.list_documents(
        TheoryTestSession, {"user_id": current_user.id}, offset, limit,
        sort_field="started_at",
    )
    try:
        page["items"] = [await session_service.finalize_if_expired(item) for item in page["items"]]
        return page
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.get("/classes/{class_id}/theory-test-sessions", response_model=SessionListResponse)
async def list_class_sessions(
    class_id: str, learner_id: str | None = None,
    offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
):
    members = await class_members(current_user, class_id)
    if learner_id is not None:
        members = [identifier for identifier in members if str(identifier) == learner_id]
    return await bank_service.list_documents(
        TheoryTestSession, {"user_id": {"$in": members}}, offset, limit, sort_field="started_at",
    )


async def get_readable_session(session_id, user):
    session = await bank_service.get_document(TheoryTestSession, session_id)
    if session.user_id == user.id:
        return session
    if user.role in {UserRole.TEACHER, UserRole.SYSTEM_ADMIN} and await can_view_learner(str(user.id), session.user_id):
        return session
    raise TheoryError("Session belongs to another user", 403)


@router.get("/theory-test-sessions/{session_id}", response_model=SessionResponse)
async def get_session(session_id: str, current_user: User = Depends(get_current_user)):
    try:
        session = await get_readable_session(session_id, current_user)
        return session_service.public_session(await session_service.finalize_if_expired(session))
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.patch("/theory-test-sessions/{session_id}/answers", response_model=SessionResponse)
async def save_answers(
    session_id: str, request: SaveAnswersRequest, current_user: User = Depends(get_current_user),
):
    try:
        session = await session_service.save_answers(session_id, str(current_user.id), request)
        return session_service.public_session(session)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.post("/theory-test-sessions/{session_id}/submit", response_model=SessionResponse)
async def submit(
    session_id: str, request: SaveAnswersRequest, current_user: User = Depends(get_current_user),
):
    try:
        session = await session_service.submit(session_id, str(current_user.id), request)
        await kafka_producer.send_event(
            "hmu.exam.theory.submitted",
            {
                "session_id": str(session.id),
                "user_id": str(current_user.id),
                "is_adaptive": False,
            },
        )
        return session_service.public_session(session)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.get("/theory-test-sessions/{session_id}/result", response_model=SessionResponse)
async def get_result(session_id: str, current_user: User = Depends(get_current_user)):
    try:
        session = await get_readable_session(session_id, current_user)
        session = await session_service.finalize_if_expired(session)
        if session.status != SessionStatus.SUBMITTED:
            raise TheoryError("Session has not been submitted", 409)
        return session_service.public_session(session)
    except TheoryError as error:
        raise theory_http_error(error) from error
