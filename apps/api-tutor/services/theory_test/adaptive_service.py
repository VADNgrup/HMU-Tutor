from uuid import uuid4
from datetime import datetime, timezone
from pymongo import ReturnDocument
from bson import BSON
from beanie.odm.utils.encoder import Encoder
from pymongo.errors import DuplicateKeyError
from models.theory_test.question import Difficulty, TheoryQuestion
from models.theory_test.test import TestItem
from models.theory_test.session import (
    GradingStatus, SessionItem, SessionStatus, UserAnswer,
)
from models.theory_test.adaptive_session import AdaptiveConfig, AdaptiveSession
from models.training.knowledge_topic import TrainingKnowledgeTopic
from schemas.theory_test.adaptive import AdaptiveSessionResponse
from schemas.theory_test.theory_test import SessionItemResponse
from services.learning.evidence_sync_service import try_update
from services.theory_test.bank_service import require_object_id, get_document
from services.theory_test.errors import TheoryError


async def list_topics():
    questions = await TheoryQuestion.find({
        "status": "PUBLISHED", "content.type": "MCQ",
    }).to_list()
    counts = {}
    for question in questions:
        content = question.content.mcq_content
        if content is None or content.correct_key not in {o.key for o in content.options}:
            continue
        for code in {key.topic_code for key in question.topic_competencies}:
            counts[code] = counts.get(code, 0) + 1
    topics = await TrainingKnowledgeTopic.find({
        "status": "PUBLISHED", "code": {"$in": list(counts)},
    }).to_list()
    return sorted([
        {"code": topic.code, "name": topic.name, "question_count": counts[topic.code]}
        for topic in topics
    ], key=lambda topic: topic["name"])


async def get_active_session(user_id):
    return await AdaptiveSession.find_one({
        "user_id": require_object_id(user_id), "status": SessionStatus.IN_PROGRESS.value,
    })

def select_next(config, items):
    '''
    Rule version 1: Loại câu đã hỏi -> chọn topic ít được hỏi nhất -> chọn độ khó dựa trên đúng sai câu trước 
    '''
    used = {item.question_id for item in items}
    remaining = [item for item in config.pool if item.question_id not in used]
    histories = {code: [item for item in items if item.selection_topic_code == code]
                 for code in config.topic_codes}
    available = [code for code in config.topic_codes
                 if any(any(key.topic_code == code for key in item.topic_competencies) for item in remaining)]
    if not available:
        raise TheoryError("No unused questions remain", 409)
    topic = min(available, key=lambda code: len(histories[code]))
    history = histories[topic]
    levels = list(Difficulty)
    target = levels.index(config.initial_difficulty)
    if history:
        last = history[-1]
        target = max(0, min(len(levels) - 1, levels.index(last.difficulty) + (1 if last.score else -1)))
    question = min(
        (item for item in remaining if any(key.topic_code == topic for key in item.topic_competencies)),
        key=lambda item: (abs(levels.index(item.difficulty) - target), str(item.question_id)),
    )
    return SessionItem(
        **question.model_dump(), item_id=uuid4().hex,
        question_seq=len(items) + 1, selection_topic_code=topic,
    )

async def get_session(session_id, user_id):
    session = await get_document(AdaptiveSession, session_id)
    if session.user_id != require_object_id(user_id):
        raise TheoryError("Session belongs to another user", 403)
    if session.status == SessionStatus.SUBMITTED:
        await try_update("adaptive_mcq", session)
    return session

async def start(request, user_id):
    owner = require_object_id(user_id)
    query = {"user_id": owner, "status": SessionStatus.IN_PROGRESS.value}
    existing = await AdaptiveSession.find_one(query)
    if existing is not None and not request.replace_active:
        if (existing.adaptive.topic_codes == request.topic_codes
                and existing.adaptive.max_questions == request.max_questions
                and existing.adaptive.initial_difficulty == request.initial_difficulty):
            return existing
        raise TheoryError("Another adaptive session is in progress", 409)

    topics = await TrainingKnowledgeTopic.find({
        "code": {"$in": request.topic_codes}, "status": "PUBLISHED",
    }).to_list()
    if {topic.code for topic in topics} != set(request.topic_codes):
        raise TheoryError("All selected topics must be active and published")
    questions = await TheoryQuestion.find({
        "topic_competencies.topic_code": {"$in": request.topic_codes},
        "status": "PUBLISHED", "content.type": "MCQ",
    }).to_list()

    pool = [TestItem(
        question_id=q.id, question_version=q.version, difficulty=q.difficulty,
        irt=q.irt, topic_competencies=q.topic_competencies,
        question_snapshot=q.content, max_score=1,
    ) for q in questions if q.content.mcq_content is not None
        and q.content.mcq_content.correct_key in {o.key for o in q.content.mcq_content.options}]
    if len(pool) < request.max_questions:
        raise TheoryError("Not enough eligible MCQ questions for N")
    if any(not any(any(key.topic_code == code for key in item.topic_competencies) for item in pool) for code in request.topic_codes):
        raise TheoryError("Each selected topic must have an eligible MCQ question")
    config = AdaptiveConfig(**request.model_dump(exclude={"replace_active"}), pool=pool)
    session = AdaptiveSession(
        user_id=owner, adaptive=config,
        items=[select_next(config, [])], mcq_max_score=request.max_questions,
    )
    if len(BSON.encode(Encoder().encode(session.model_dump()))) > 15_000_000:
        raise TheoryError("Question pool is too large; select fewer topics")
    if existing is not None:
        cancelled = await AdaptiveSession.get_motor_collection().update_one(
            {"_id": existing.id, "user_id": owner, "status": "IN_PROGRESS", "version": existing.version},
            {"$set": {"status": SessionStatus.CANCELLED.value, "updated_at": datetime.now(timezone.utc)},
             "$inc": {"version": 1}},
        )
        if cancelled.modified_count != 1:
            raise TheoryError("Session changed; reload before starting a new session", 409)
    try:
        await session.insert()
    except DuplicateKeyError as error:
        raise TheoryError("Another session was started; reload your active session", 409) from error
    return session

async def answer(session_id, user_id, request):
    session = await get_session(session_id, user_id)
    previous = next((item for item in session.items if item.item_id == request.item_id), None)
    if previous is not None and previous.answered_at is not None:
        if previous.user_answer.mcq_selected == request.mcq_selected:
            return session  
        raise TheoryError("This answer is already locked", 409)
    if session.status != SessionStatus.IN_PROGRESS or session.version != request.expected_version:
        raise TheoryError("Session changed; reload before answering", 409)
    current = session.items[-1]
    if current.item_id != request.item_id:
        raise TheoryError("Only the current question can be answered", 409)
    content = current.question_snapshot.mcq_content
    if request.mcq_selected not in {option.key for option in content.options}:
        raise TheoryError("Invalid MCQ option")
    now = datetime.now(timezone.utc)
    current.user_answer = UserAnswer(mcq_selected=request.mcq_selected)
    current.answered_at = now
    current.score = 1 if request.mcq_selected == content.correct_key else 0
    current.grading_status = GradingStatus.GRADED
    session.mcq_score = sum(item.score or 0 for item in session.items)
    if len(session.items) == session.adaptive.max_questions:
        session.status = SessionStatus.SUBMITTED
        session.submitted_at = session.graded_at = now
    else:
        session.items.append(select_next(session.adaptive, session.items))

    updated = await _persist(session, now)
    if updated is None:
        latest = await get_session(session_id, user_id)
        saved = next((item for item in latest.items if item.item_id == request.item_id), None)
        if saved and saved.answered_at and saved.user_answer.mcq_selected == request.mcq_selected:
            return latest
        raise TheoryError("Session changed; reload before answering", 409)
    return updated


async def _persist(session, now):
    values = session.model_dump(include={
        "items", "status", "mcq_score", "submitted_at", "graded_at",
    })
    values["updated_at"] = now
    updated = await AdaptiveSession.get_motor_collection().find_one_and_update(
        {"_id": session.id, "user_id": session.user_id, "version": session.version,
         "status": SessionStatus.IN_PROGRESS.value},
        {"$set": Encoder().encode(values), "$inc": {"version": 1}},
        return_document=ReturnDocument.AFTER,
    )
    if updated is None:
        return None
    document = AdaptiveSession.model_validate(updated)
    if document.status == SessionStatus.SUBMITTED:
        await try_update("adaptive_mcq", document)
    return document

def public_session(session):
    config = session.adaptive
    items = [SessionItemResponse(
        **item.model_dump(include=set(SessionItemResponse.model_fields) - {"type", "stem", "image_url", "options"}),
        type=item.question_snapshot.type, stem=item.question_snapshot.stem,
        image_url=item.question_snapshot.image_url,
        options=item.question_snapshot.mcq_content.options,
    ) for item in session.items]
    fields = set(AdaptiveSessionResponse.model_fields) - {
        "items", "topic_codes", "max_questions", "initial_difficulty", "answered_count",
    }
    return AdaptiveSessionResponse(
        **session.model_dump(include=fields), items=items,
        topic_codes=config.topic_codes, max_questions=config.max_questions,
        initial_difficulty=config.initial_difficulty,
        answered_count=sum(item.answered_at is not None for item in session.items),
    )
