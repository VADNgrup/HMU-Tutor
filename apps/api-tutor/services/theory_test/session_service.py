from datetime import datetime, timedelta, timezone
from uuid import uuid4
import logging
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from models.theory_test.question import QuestionType
from models.theory_test.session import (
    GradingStatus, SessionItem, SessionStatus, TestSnapshot, TheoryTestSession,
)
from models.theory_test.test import TheoryTest
from schemas.theory_test.theory_test import SaveAnswersRequest, SessionItemResponse, SessionResponse
from services.theory_test.bank_service import get_document, require_object_id
from services.theory_test.errors import TheoryError
from schemas.theory_test.sa_grading import SAGradingRequest
from services.theory_test.sa_grading_service import grade_answer

logger = logging.getLogger(__name__)

def utc_now() -> datetime:
    return datetime.now(timezone.utc)

def is_expired(session: TheoryTestSession, now: datetime) -> bool:
    return session.expires_at is not None and session.expires_at.replace(tzinfo=timezone.utc) <= now

async def get_owned(session_id: str, user_id: str) -> TheoryTestSession:
    session = await get_document(TheoryTestSession, session_id)
    if session.user_id != require_object_id(user_id):
        raise TheoryError("Session belongs to another user", 403)
    return session

async def start(test_id: str, user_id: str) -> TheoryTestSession:
    test = await get_document(TheoryTest, test_id)
    if not test.is_active:
        raise TheoryError("Test is inactive", 409)
    owner_id = require_object_id(user_id)
    query = {"user_id": owner_id, "status": SessionStatus.IN_PROGRESS.value}
    existing = await TheoryTestSession.find_one(query)
    if existing is not None:
        return await finalize_if_expired(existing)
    now = utc_now()
    session = TheoryTestSession(
        user_id=owner_id, test_id=test.id, test_version=test.version,
        test_snapshot=TestSnapshot(
            title=test.title, topic_code=test.topic_code, topic_name=test.topic_name,
            time_limit_seconds=test.time_limit_seconds,
        ),
        items=[
            SessionItem(**item.model_dump(), item_id=uuid4().hex, question_seq=index)
            for index, item in enumerate(test.questions, start=1)
        ],
        mcq_max_score=sum(
            item.max_score for item in test.questions if item.question_snapshot.type == QuestionType.MCQ
        ),
        total_max_score=sum(item.max_score for item in test.questions),
        started_at=now,
        expires_at=now + timedelta(seconds=test.time_limit_seconds) if test.time_limit_seconds else None,
        created_at=now, updated_at=now,
    )
    try:
        await session.insert()
    except DuplicateKeyError:
        existing = await TheoryTestSession.find_one(query)
        if existing is None:
            raise TheoryError("Session changed; retry starting the test", 409)
        return await finalize_if_expired(existing)
    return session

def apply_answers(session: TheoryTestSession, request: SaveAnswersRequest, now: datetime) -> None:
    by_id = {item.item_id: item for item in session.items}
    for entry in request.answers:
        item = by_id.get(entry.item_id)
        if item is None:
            raise TheoryError("Answer item does not belong to this session")
        answer = entry.user_answer
        if item.question_snapshot.type == QuestionType.MCQ:
            keys = {option.key for option in item.question_snapshot.mcq_content.options}
            if answer.sa_text is not None or (answer.mcq_selected is not None and answer.mcq_selected not in keys):
                raise TheoryError("Invalid MCQ answer")
        elif answer.mcq_selected is not None:
            raise TheoryError("SA accepts only sa_text")
        item.user_answer = answer.model_copy(deep=True)
        item.answered_at = now

async def grade(session: TheoryTestSession, now: datetime) -> None:
    pending = False
    for item in session.items:
        if item.question_snapshot.type == QuestionType.MCQ:
            correct = item.user_answer.mcq_selected == item.question_snapshot.mcq_content.correct_key
            item.score = item.max_score if correct else 0
            item.grading_status = GradingStatus.GRADED
        else:
            item.score = None
            item.level = None
            item.similarity = None
            item.grading_status = GradingStatus.PENDING
            content = item.question_snapshot.sa_content
            if content is not None and content.answer_points:
                try:
                    result = await grade_answer(SAGradingRequest(
                        answer_points=content.answer_points,
                        student_answer=item.user_answer.sa_text or "",
                    ))
                    item.level = result.level
                    item.similarity = result.similarity
                    item.grading_status = GradingStatus.GRADED
                except Exception:
                    logger.exception("Failed to grade SA item %s", item.item_id)
            pending = pending or item.grading_status == GradingStatus.PENDING
    session.status = SessionStatus.SUBMITTED
    session.grading_status = GradingStatus.PENDING if pending else GradingStatus.GRADED
    session.mcq_score = sum(item.score or 0 for item in session.items)
    session.total_score = None if any(
        item.question_snapshot.type == QuestionType.SA for item in session.items
    ) else session.mcq_score
    session.submitted_at = session.expires_at if is_expired(session, now) else now
    session.graded_at = None if pending else now

async def _persist(
    session: TheoryTestSession, now: datetime, *, require_unexpired: bool = False,
    expected_status: SessionStatus = SessionStatus.IN_PROGRESS,
):
    query = {
        "_id": session.id, "user_id": session.user_id,
        "version": session.version, "status": expected_status.value,
    }
    if require_unexpired:
        query["$or"] = [{"expires_at": None}, {"expires_at": {"$gt": now}}]
    values = session.model_dump(include={
        "items", "status", "grading_status", "mcq_score", "total_score", "submitted_at", "graded_at",
    })
    values["updated_at"] = now
    updated = await TheoryTestSession.get_motor_collection().find_one_and_update(
        query, {"$set": values, "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    document = TheoryTestSession.model_validate(updated) if updated is not None else None
    if document is not None and document.status == SessionStatus.SUBMITTED:
        from services.learning.evidence_sync_service import try_update
        await try_update("theory_test", document)
    return document

async def finalize_if_expired(session: TheoryTestSession) -> TheoryTestSession:
    for _ in range(3):
        now = utc_now()
        if session.status != SessionStatus.IN_PROGRESS or not is_expired(session, now):
            return session
        await grade(session, now)
        updated = await _persist(session, now)
        if updated is not None:
            return updated
        # Re-read after a concurrent save/submit; never overwrite its answers.
        session = await get_owned(str(session.id), str(session.user_id))
    raise TheoryError("Session changed while expiring; retry", 409)

async def save_answers(session_id: str, user_id: str, request: SaveAnswersRequest):
    session = await get_owned(session_id, user_id)
    now = utc_now()
    if is_expired(session, now):
        await finalize_if_expired(session)
        raise TheoryError("Time limit reached; answers are locked", 409)
    if session.status != SessionStatus.IN_PROGRESS or session.version != request.expected_version:
        raise TheoryError("Session submitted or changed; reload before saving", 409)
    apply_answers(session, request, now)
    updated = await _persist(session, now, require_unexpired=True)
    if updated is None:
        raise TheoryError("Session changed; reload before saving", 409)
    return updated

async def submit(session_id: str, user_id: str, request: SaveAnswersRequest):
    session = await get_owned(session_id, user_id)
    if session.status == SessionStatus.SUBMITTED:
        if session.grading_status == GradingStatus.PENDING:
            await grade(session, session.submitted_at or utc_now())
            updated = await _persist(session, utc_now(), expected_status=SessionStatus.SUBMITTED)
            return updated if updated is not None else await get_owned(session_id, user_id)
        from services.learning.evidence_sync_service import try_update
        await try_update("theory_test", session)
        return session
    now = utc_now()
    if is_expired(session, now):
        return await finalize_if_expired(session)
    if session.version != request.expected_version:
        raise TheoryError("Session changed; reload before submitting", 409)
    apply_answers(session, request, now)
    await grade(session, now)
    updated = await _persist(session, now, require_unexpired=True)
    if updated is not None:
        return updated
    latest = await get_owned(session_id, user_id)
    if latest.status == SessionStatus.SUBMITTED:
        return latest
    raise TheoryError("Session changed; reload before submitting", 409)

def public_session(session: TheoryTestSession) -> SessionResponse:
    values = session.model_dump(exclude={"items"})
    return SessionResponse(
        **values,
        items=[
            SessionItemResponse(
                item_id=item.item_id, question_id=item.question_id, question_seq=item.question_seq,
                topic_codes=list(item.topic_codes),
                competency_refs=[ref.model_copy(deep=True) for ref in item.competency_refs],
                type=item.question_snapshot.type, stem=item.question_snapshot.stem,
                image_url=item.question_snapshot.image_url,
                options=item.question_snapshot.mcq_content.options if item.question_snapshot.mcq_content else None,
                max_score=item.max_score, user_answer=item.user_answer,
                answered_at=item.answered_at, grading_status=item.grading_status, score=item.score,
                level=item.level, similarity=item.similarity,
            )
            for item in session.items
        ],
    )
