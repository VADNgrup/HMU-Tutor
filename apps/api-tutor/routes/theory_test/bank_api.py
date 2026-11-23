from models.learning_irt import ContentStatus
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from core.dependencies import require_role
from models import TheoryQuestion, TheoryTest, UserRole
from schemas.theory_test.theory_test import (
    QuestionCreateRequest, QuestionReplaceRequest, QuestionResponse, QuestionListResponse,
    TestCreateRequest, TestReplaceRequest, TestAdminResponse, TestAdminListResponse,
)
from services.theory_test import bank_service as service
from services.theory_test.errors import TheoryError
from schemas.tutor.learning_irt import IRTItemConfigRequest, ContentStatusRequest, CopyVersionRequest
from services.learning import irt_config_service
from utils.excel_parser import ExcelParser
from .common import theory_http_error

router = APIRouter(prefix="/api/v1/admin/theory", tags=["Theory Bank"], dependencies=[Depends(require_role(UserRole.SYSTEM_ADMIN))],)

@router.post("/questions", response_model=QuestionResponse, status_code=201)
async def create_question(request: QuestionCreateRequest):
    try:
        return await service.create_question(request)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.get("/questions", response_model=QuestionListResponse)
async def list_questions(
    status: ContentStatus | None = None,
    topic_code: str | None = None,
    offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
):
    query = {} if status is None else {"status": status}
    if topic_code is not None:
        query["topic_competencies.topic_code"] = topic_code
    return await service.list_documents(TheoryQuestion, query, offset, limit)

@router.post("/questions/bulk-upload")
async def upload_questions(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(('.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="Required Excel file")
    try:
        contents = await file.read()
        questions_data = ExcelParser.parse_questions_excel(contents)
    except Exception as error:
        raise HTTPException(status_code=400, detail=f"Error reading file: {str(error)}") from error
    return await service.bulk_create_questions(questions_data)

@router.get("/questions/{question_id}", response_model=QuestionResponse)
async def get_question(question_id: str):
    try:
        return await service.get_document(TheoryQuestion, question_id)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.put("/questions/{question_id}", response_model=QuestionResponse)
async def replace_question(question_id: str, request: QuestionReplaceRequest):
    try:
        return await service.replace_question(question_id, request)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.patch("/questions/{question_id}/irt")
async def configure_question_irt(question_id: str, request: IRTItemConfigRequest):
    return await irt_config_service.configure("question", question_id, request)


@router.patch("/questions/{question_id}/status", response_model=QuestionResponse)
async def set_question_status(question_id: str, request: ContentStatusRequest):
    return await irt_config_service.set_status("question", question_id, request.status)


@router.post("/questions/{question_id}/copy-version", response_model=QuestionResponse, status_code=201)
async def copy_question_version(question_id: str, request: CopyVersionRequest):
    return await irt_config_service.copy_version("question", question_id, request)

@router.delete("/questions/{question_id}", status_code=204)
async def delete_question(question_id: str, expected_version: int = Query(..., ge=1)):
    try:
        await service.deactivate(TheoryQuestion, question_id, expected_version)
        return Response(status_code=204)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.post("/tests", response_model=TestAdminResponse, status_code=201)
async def create_test(request: TestCreateRequest):
    try:
        return await service.create_test(request)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.get("/tests", response_model=TestAdminListResponse)
async def list_tests(
    topic_code: str | None = None, is_active: bool | None = None,
    offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
):
    query = {}
    if topic_code is not None:
        query["topic_code"] = topic_code
    if is_active is not None:
        query["is_active"] = is_active
    return await service.list_documents(TheoryTest, query, offset, limit)

@router.get("/tests/{test_id}", response_model=TestAdminResponse)
async def get_test(test_id: str):
    try:
        return await service.get_document(TheoryTest, test_id)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.put("/tests/{test_id}", response_model=TestAdminResponse)
async def replace_test(test_id: str, request: TestReplaceRequest):
    try:
        return await service.replace_test(test_id, request)
    except TheoryError as error:
        raise theory_http_error(error) from error

@router.delete("/tests/{test_id}", status_code=204)
async def delete_test(test_id: str, expected_version: int = Query(..., ge=1)):
    try:
        await service.deactivate(TheoryTest, test_id, expected_version)
        return Response(status_code=204)
    except TheoryError as error:
        raise theory_http_error(error) from error
