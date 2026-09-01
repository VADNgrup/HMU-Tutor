from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional
from uuid import UUID

from core.database import get_db
from core.dependencies import get_current_user, require_role, require_class_access
from models.auth.user import User, UserRole
from models.class_.class_member import ClassMember
from schemas.class_.class_ import ClassCreate, ClassUpdate, ClassResponse, ClassListResponse
from schemas.class_.class_member import ClassMemberListResponse
from services.class_ import class_service, class_member_service
from utils.excel_parser import ExcelParser

router = APIRouter(prefix="/api/v1/classes", tags=["Class Configuration & Retrieval"])

# Class Configuration 

@router.post("", response_model=ClassResponse, status_code=status.HTTP_201_CREATED)
async def create_class(
    class_in: ClassCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    return await class_service.create_class(db, class_in)

@router.post("/bulk-upload")
async def bulk_upload_classes(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="Required Excel File")
    
    try:
        contents = await file.read()
        classes_data = ExcelParser.parse_classes_excel(contents)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error reading file: {str(e)}")
    
    result = await class_service.bulk_create_classes(db, classes_data)
    return result

@router.patch("/{class_id}", response_model=ClassResponse)
async def update_class(
    class_id: UUID,
    class_in: ClassUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    updated_class = await class_service.update_class(db, class_id, class_in)
    if not updated_class:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Class not found")
    return updated_class

@router.delete("/{class_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_class(
    class_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    is_deleted = await class_service.delete_class(db, class_id)
    if not is_deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Class not found")

@router.patch("/{class_id}/activate", response_model=ClassResponse)
async def toggle_class_active(
    class_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    updated_class = await class_service.toggle_class_active(db, class_id)
    if not updated_class:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Class not found")
    return updated_class

# --- Class Retrieval ---

@router.get("", response_model=ClassListResponse)
async def get_classes(
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    classes, total = await class_service.get_classes(db, current_user, offset, limit)
    return {"classes": classes, "total": total, "offset": offset, "limit": limit}

@router.get("/{class_id}", response_model=ClassResponse)
async def get_class(
    class_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    class_obj = await class_service.get_class(db, class_id)
    if not class_obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Class not found")
    
    if current_user.role != UserRole.SYSTEM_ADMIN:
        # Kiểm tra membership nếu không phải admin
        member = await class_member_service.check_membership(db, class_id, current_user.id)
        if not member:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
            
    return class_obj

@router.get("/{class_id}/roster", response_model=ClassMemberListResponse)
async def get_class_roster(
    class_id: UUID,
    offset: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    member_access: ClassMember = Depends(require_class_access) 
):
    roster, total = await class_member_service.get_class_roster(db, class_id, offset, limit)
    return {"members": roster, "total": total, "offset": offset, "limit": limit}


@router.get("/search", response_model=ClassListResponse)
async def search_classes(
    name: Optional[str] = None,
    academic_year: Optional[str] = None,
    is_active: Optional[bool] = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    classes, total = await class_service.search_classes(db, name, academic_year, is_active, offset, limit)
    return {"classes": classes, "total": total, "offset": offset, "limit": limit}