from beanie import PydanticObjectId
from fastapi import APIRouter, Depends, Query
from auth.current_user import require_role
from models.enums import RecordStatus, UserRole
from schemas.osce_exam import ExamCreate, ExamUpdate, ExamVersionRequest, ExamStatusRequest, ExamPreviewRequest
from service.crud.osce_exam_service import OsceExamService

admin_role = require_role(UserRole.SYSTEM_ADMIN, UserRole.TEACHER)
router = APIRouter(dependencies=[Depends(admin_role)])
service = OsceExamService()


@router.post("", status_code=201)
async def create_exam(payload: ExamCreate, user=Depends(admin_role)):
    return await service.create(payload, user.id)


@router.get("")
async def list_exams(specialty_code: str | None = None, status: RecordStatus | None = None, q: str = "",
                     page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100)):
    return await service.list(specialty_code, status, q, page, page_size)


@router.get("/{exam_id}")
async def get_exam(exam_id: PydanticObjectId):
    return await service._view(await service.get(exam_id))


@router.put("/{exam_id}")
async def update_exam(exam_id: PydanticObjectId, payload: ExamUpdate):
    return await service.update(exam_id, payload)


@router.post("/{exam_id}/validate")
async def validate_exam(exam_id: PydanticObjectId, payload: ExamVersionRequest):
    return await service.validate(exam_id, payload.expected_edit_version)


@router.post("/{exam_id}/publish")
async def publish_exam(exam_id: PydanticObjectId, payload: ExamVersionRequest):
    return await service.publish(exam_id, payload.expected_edit_version)


@router.patch("/{exam_id}/status")
async def set_exam_status(exam_id: PydanticObjectId, payload: ExamStatusRequest):
    return await service.status(exam_id, payload)


@router.delete("/{exam_id}")
async def delete_exam(exam_id: PydanticObjectId, payload: ExamVersionRequest):
    return await service.delete(exam_id, payload.expected_edit_version)


@router.post("/{exam_id}/preview", status_code=201)
async def preview_exam(exam_id: PydanticObjectId, payload: ExamPreviewRequest, user=Depends(admin_role)):
    return await service.preview(exam_id, payload, user)
