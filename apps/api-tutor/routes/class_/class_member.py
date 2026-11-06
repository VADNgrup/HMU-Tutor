from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File

from core.database import get_db
from core.dependencies import get_current_user, require_role
from models import User, UserRole
from schemas.class_.class_member import ClassMemberCreate, ClassMemberAssign, ClassMemberResponse
from services.class_ import class_member_service
from utils.excel_parser import ExcelParser

router = APIRouter(prefix="/api/v1/classes/{class_id}/members", tags=["Member Management"])

@router.post("", response_model=ClassMemberResponse, status_code=status.HTTP_201_CREATED)
async def add_member(
    class_id: str,
    member_in: ClassMemberCreate,
    db=Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN)) 
):
    new_member = await class_member_service.add_member(db, class_id, member_in.user_id, member_in.class_role)
    if not new_member:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="User is already a member of this class")
    return new_member

@router.post("/bulk-upload")
async def bulk_add_members():
    pass

@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    class_id: str,
    user_id: str,
    db=Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    is_removed = await class_member_service.remove_member(db, class_id, user_id)
    if not is_removed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in this class")

@router.patch("/{user_id}/role", response_model=ClassMemberResponse)
async def assign_class_role(
    class_id: str,
    user_id: str,
    role_in: ClassMemberAssign,
    db=Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN)) 
):
    updated_member = await class_member_service.assign_class_role(db, class_id, user_id, role_in.class_role)
    if not updated_member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in this class")
    return updated_member
