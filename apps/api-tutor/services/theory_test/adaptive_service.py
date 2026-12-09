from uuid import uuid4
from hashlib import sha256
from datetime import datetime, timezone
from pymongo import ReturnDocument
from bson import BSON, ObjectId
from beanie.odm.utils.encoder import Encoder
from pymongo.errors import DuplicateKeyError
from models.theory_test.question import Difficulty, TheoryQuestion
from models.theory_test.test import TestItem
from models.theory_test.session import (
    GradingStatus, SessionItem, SessionStatus, UserAnswer,
)
from models.theory_test.adaptive_session import AdaptiveConfig, AdaptiveSession, EvidenceTarget
from models.training.knowledge_topic import TrainingKnowledgeTopic
from schemas.theory_test.adaptive import AdaptiveSessionResponse
from schemas.theory_test.theory_test import SessionItemResponse
from services.learning.evidence_sync_service import try_update
from models.tutor.learning_profile import LearningProfile
from models.training.competency_framework import TrainingCompetencyFramework
from services.learning.learning_profile_updater import read_evidence
from services.learning.evidence_parameters import attach_parameters
from services.learning.profile_calculator import select_evidence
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

async def snapshot_evidence(owner, topics):
    profile = await LearningProfile.find_one({"user_id": owner})
    evidence = read_evidence(profile) if profile else []
    await attach_parameters(evidence)
    codes = {ref.key.competency_code for topic in topics for ref in topic.competencies}
    frameworks = await TrainingCompetencyFramework.find({
        "status": "PUBLISHED",
        "domain_competencies.competencies.code": {"$in": sorted(codes)},
    }).to_list()
    targets = []
    for framework in frameworks:
        policy = framework.irt
        if policy is None:
            continue
        competencies = {c.code for d in framework.domain_competencies for c in d.competencies}
        if not competencies.intersection(codes):
            continue
        if policy.k < policy.min_evidence:
            raise TheoryError("IRT k must be at least min_evidence")
        for topic in topics:
            for ref in topic.competencies:
                code = ref.key.competency_code
                if code not in competencies:
                    continue
                values = [e for e in evidence if any(
                    key.topic_code == topic.code and key.competency_code == code
                    for key in e.topic_competencies)]
                targets.append(EvidenceTarget(
                    topic_code=topic.code, competency_code=code,
                    model_version=policy.model_version, min_evidence=policy.min_evidence,
                    initial_count=len(select_evidence(values, policy)),
                ))
    return targets

def contributes(question, target):
    return (question.irt is not None and question.irt.model == "2pl"
            and question.irt.model_version == target.model_version
            and any(key.topic_code == target.topic_code
                    and key.competency_code == target.competency_code
                    for key in question.topic_competencies))

def difficulty_target(history):
    levels = list(Difficulty)
    target = levels.index(Difficulty.MEDIUM)
    streak = 0
    for item in history:
        actual = levels.index(item.difficulty)
        if not item.score:
            target = max(0, actual - 1)
            streak = 0
        elif actual == target:
            streak += 1
            if streak == 2:
                target = min(len(levels) - 1, target + 1)
                streak = 0
        else:
            streak = 0
    return target

def select_next(config, items, session_id=""):
    used = {item.question_id for item in items}
    remaining = [item for item in config.pool if item.question_id not in used]
    answered = [item for item in items if item.answered_at is not None]
    histories = {code: [item for item in answered if item.selection_topic_code == code]
                 for code in config.topic_codes}
    candidates = {code: [item for item in remaining if any(
        key.topic_code == code for key in item.topic_competencies)] for code in config.topic_codes}
    available = [code for code in config.topic_codes if candidates[code]]
    if not available:
        raise TheoryError("No unused questions remain", 409)
    deficits = []
    for target in config.evidence_targets:
        count = target.initial_count + sum(
            contributes(item, target) for item in answered)
        if count < target.min_evidence:
            deficits.append((target, count / target.min_evidence))
    actionable = {code: [(t, ratio) for t, ratio in deficits
                        if t.topic_code == code and any(contributes(q, t) for q in candidates[code])]
                  for code in available}
    priority = [code for code in available if actionable[code]] or available
    topic = min(priority, key=lambda code: (
        len(histories[code]),
        min((ratio for _, ratio in actionable[code]), default=1),
        histories[code][-1].question_seq if histories[code] else 0,
        config.topic_codes.index(code),
    ))
    target_level = difficulty_target(histories[topic])
    questions = candidates[topic]
    if actionable[topic]:
        questions = [q for q in questions if any(contributes(q, t) for t, _ in actionable[topic])]
    levels = list(Difficulty)
    question = min(questions, key=lambda item: (
        abs(levels.index(item.difficulty) - target_level),
        -sum(contributes(item, t) for t, _ in deficits),
        sha256(f"{session_id}:{item.question_id}".encode()).hexdigest(),
    ))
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
                and existing.adaptive.max_questions == request.max_questions):
            return existing
        raise TheoryError("Another adaptive session is in progress", 409)

    topics = await TrainingKnowledgeTopic.find({
        "code": {"$in": request.topic_codes}, "status": "PUBLISHED",
    }).to_list()
    if {topic.code for topic in topics} != set(request.topic_codes):
        raise TheoryError("All selected topics must be active and published")

    # Kiểm tra số lượng câu hỏi tối thiểu theo k của từng chủ đề
    try:
        from models.web_setting import WebSetting
        setting = await WebSetting.find_one({"name": "adapt-practice-config"})
        k_min = int(setting.config.get("min_questions_per_topic", 3)) if setting and setting.config else 3
    except Exception:
        k_min = 3

    min_required = len(request.topic_codes) * k_min
    if request.max_questions < min_required:
        raise TheoryError(f"Cần tối thiểu {min_required} câu hỏi cho {len(request.topic_codes)} chủ đề đã chọn ({k_min} câu/chủ đề)", 400)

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
    config = AdaptiveConfig(
        **request.model_dump(exclude={"replace_active"}), pool=pool,
        evidence_targets=await snapshot_evidence(owner, topics),
    )
    session_id = ObjectId()
    session = AdaptiveSession(
        id=session_id, user_id=owner, adaptive=config,
        items=[select_next(config, [], session_id)], mcq_max_score=request.max_questions,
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
        session.items.append(select_next(session.adaptive, session.items, session.id))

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
        "items", "topic_codes", "max_questions", "answered_count",
    }
    return AdaptiveSessionResponse(
        **session.model_dump(include=fields), items=items,
        topic_codes=config.topic_codes, max_questions=config.max_questions,
        answered_count=sum(item.answered_at is not None for item in session.items),
    )
