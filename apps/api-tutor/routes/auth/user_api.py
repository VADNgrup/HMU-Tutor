from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from core.database import get_db
from core.dependencies import get_current_user, require_role
from models import User, UserRole
from services.auth.user_service import get_users, get_user, update_user, bulk_create_users
from schemas.auth.user import UserResponse, UserUpdate, ProfileUpdateRequest
from utils.excel_parser import ExcelParser

router = APIRouter(prefix="/api/v1/users", tags=["User Management"])

@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user

@router.patch("/me", response_model=UserResponse)
async def update_my_profile(
    update_data: ProfileUpdateRequest,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    user_update = UserUpdate(**update_data.model_dump(exclude_unset=True))
    user = await update_user(db, str(current_user.id), user_update)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

@router.get("", response_model=list[UserResponse])
async def list_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, le=100),
    db=Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    return await get_users(db, skip, limit)

@router.get("/{user_id}", response_model=UserResponse)
async def one_user(
    user_id: str,
    db=Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    return await get_user(db, user_id)

@router.patch("/{user_id}", response_model=UserResponse)
async def update_user_route(
    user_id: str,
    update_data: UserUpdate,
    db=Depends(get_db),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN))
):
    user = await update_user(db, user_id, update_data)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

@router.post("/bulk-upload")
async def upload_users(
    file: UploadFile = File(...),
    current_user: User = Depends(require_role(UserRole.SYSTEM_ADMIN)),
    db=Depends(get_db)
):
    if not file.filename.endswith(('.xlsx', '.xls')):
        raise HTTPException(status_code=400, detail="Required Excel file")
    
    try:
        contents = await file.read()
        users_data = ExcelParser.parse_users_excel(contents)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error reading file: {str(e)}")
    
    result = await bulk_create_users(db, users_data)
    return result
