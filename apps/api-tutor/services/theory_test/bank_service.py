from datetime import datetime, timezone
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from core.objectid import parse_object_id
from models import QuestionType, TheoryQuestion, TestItem, TheoryTest
from schemas.theory_test.theory_test import (
    QuestionCreateRequest, QuestionReplaceRequest,
    TestCreateRequest, TestReplaceRequest, TestSummaryResponse,
)
from services.theory_test.errors import TheoryError
from services.learning.irt_config_service import apply_framework_model_version

def require_object_id(value: str):
    object_id = parse_object_id(value)
    if object_id is None:
        raise TheoryError("Invalid ObjectId")
    return object_id

async def get_document(model, document_id: str):
    document = await model.get(require_object_id(document_id))
    if document is None:
        raise TheoryError("Document not found", 404)
    return document

async def list_documents(model, query: dict, offset: int, limit: int, *, sort_field: str = "created_at"):
    total = await model.find(query).count()
    items = await model.find(query).sort(
        [(sort_field, -1), ("_id", -1)]
    ).skip(offset).limit(limit).to_list()
    return {"items": items, "total": total, "offset": offset, "limit": limit}

async def _insert(document):
    try:
        await document.insert()
    except DuplicateKeyError as error:
        raise TheoryError("Code already exists or topic already has an active test", 409) from error
    return document

async def _replace(model, document_id: str, expected_version: int, values: dict):
    document = await get_document(model, document_id)
    if model is TheoryQuestion and document.status != "DRAFT":
        raise TheoryError("Only DRAFT questions can be edited; copy a new version", 409)
    values["updated_at"] = datetime.now(timezone.utc)
    try:
        updated = await model.get_motor_collection().find_one_and_update(
            {"_id": require_object_id(document_id), "version": expected_version,
             **({"status": "DRAFT"} if model is TheoryQuestion else {})},
            {"$set": values, "$inc": {"version": 1}},
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError as error:
        raise TheoryError("Code already exists or topic already has an active test", 409) from error
    if updated is None:
        raise TheoryError("Document changed; reload and retry", 409)
    return model.model_validate(updated)

async def create_question(request: QuestionCreateRequest):
    values = request.model_dump()
    irt = await apply_framework_model_version(request.irt, [key.competency_code for key in request.topic_competencies])
    values["irt"] = irt.model_dump() if irt else None
    return await _insert(TheoryQuestion(**values))

async def bulk_create_questions(questions_data: list[dict]) -> dict:
    results = {"success": 0, "failed": 0, "errors": [], "created_question_ids": []}
    for idx, data in enumerate(questions_data, start=1):
        try:
            request = QuestionCreateRequest.model_validate(data)
            existing = await TheoryQuestion.find_one({"code": request.code})
            if existing:
                results["failed"] += 1
                results["errors"].append(f"Row {idx}: Code {request.code} already exists")
                continue
            question = await create_question(request)
            results["success"] += 1
            results["created_question_ids"].append(str(question.id))
        except Exception as error:
            results["failed"] += 1
            results["errors"].append(f"Row {idx}: {str(error)}")
    return results

async def replace_question(question_id: str, request: QuestionReplaceRequest):
    request.irt = await apply_framework_model_version(request.irt, [key.competency_code for key in request.topic_competencies])
    return await _replace(
        TheoryQuestion, question_id, request.expected_version,
        request.model_dump(exclude={"expected_version"}),
    )

async def _test_values(request: TestCreateRequest) -> dict:
    ids = [item.question_id for item in request.questions]
    questions = await TheoryQuestion.find({"_id": {"$in": ids}, "status": "PUBLISHED"}).to_list()
    by_id = {question.id: question for question in questions}
    if len(by_id) != len(ids):
        raise TheoryError("All questions must exist and be PUBLISHED")
    values = request.model_dump(exclude={"expected_version", "questions"})
    values["questions"] = [
        TestItem(
            difficulty=by_id[item.question_id].difficulty,
            question_id=item.question_id,
            question_version=by_id[item.question_id].version,
            irt=by_id[item.question_id].irt,
            topic_competencies=[key.model_copy(deep=True) for key in by_id[item.question_id].topic_competencies],
            question_snapshot=by_id[item.question_id].content.model_copy(deep=True),
            max_score=item.max_score,
        ).model_dump()
        for item in request.questions
    ]
    return values

async def create_test(request: TestCreateRequest):
    return await _insert(TheoryTest(**await _test_values(request)))

async def replace_test(test_id: str, request: TestReplaceRequest):
    return await _replace(
        TheoryTest, test_id, request.expected_version, await _test_values(request),
    )

async def deactivate(model, document_id: str, expected_version: int):
    document = await get_document(model, document_id)
    if model is TheoryQuestion:
        if document.status != "DRAFT":
            raise TheoryError("Only DRAFT questions can be deleted", 409)
        oid = require_object_id(document_id)
        is_used = await TheoryTest.find({"questions.question_id": oid}).count() > 0
        if not is_used:
            deleted = await model.get_motor_collection().delete_one(
                {"_id": oid, "version": expected_version, "status": "DRAFT"}
            )
            if deleted.deleted_count == 0:
                raise TheoryError("Document changed; reload and retry", 409)
            return
        raise TheoryError("Question is referenced by a test; copy a new version", 409)
    await _replace(model, document_id, expected_version, {"is_active": False})

def test_summary(document: TheoryTest) -> TestSummaryResponse:
    mcq_count = sum(item.question_snapshot.type == QuestionType.MCQ for item in document.questions)
    return TestSummaryResponse(
        id=document.id, code=document.code, title=document.title,
        topic_code=document.topic_code, topic_name=document.topic_name,
        version=document.version, time_limit_seconds=document.time_limit_seconds,
        total_questions=len(document.questions), mcq_count=mcq_count,
        sa_count=len(document.questions) - mcq_count,
        total_max_score=sum(item.max_score for item in document.questions),
    )
