from typing import Optional
from fastapi import Body, APIRouter, HTTPException, Depends, Query
from passlib.context import CryptContext

from auth.jwt_handler import sign_jwt
from auth.jwt_bearer import JWTBearer
from helpers import UserHelper
from schemas.osce.schemas import User as UserSchema
from schemas.user import UserData, UserSignIn, UserCreate

router = APIRouter()
hash_helper = CryptContext(schemes=["bcrypt"], deprecated="auto")
user_helper = UserHelper()


@router.post("/login")
def user_login(user_credentials: UserSignIn = Body(...)):
    user_exists = user_helper.get_by_username(user_credentials.username)

    if user_exists:
        is_password_valid = hash_helper.verify(user_credentials.password, user_exists.password)
        if is_password_valid:
            return sign_jwt(user_credentials.username)

        raise HTTPException(status_code=403, detail="Tài khoản hoặc mật khẩu không chính xác")

    raise HTTPException(status_code=403, detail="Tài khoản hoặc mật khẩu không chính xác")


@router.post("/signup", response_model=UserData, summary="API public - Đăng ký tài khoản mới")
def user_signup(user_data: UserCreate = Body(...)):
    username_exists = user_helper.get_by_username(user_data.username)
    if username_exists:
        raise HTTPException(
            status_code=409, detail="Username này đã được sử dụng"
        )

    email_exists = user_helper.get_by_email(user_data.email)
    if email_exists:
        raise HTTPException(
            status_code=409, detail="Email này đã được đăng ký"
        )

    hashed_password = hash_helper.hash(user_data.password)

    new_user = UserSchema(
        name=user_data.name,
        username=user_data.username,
        password=hashed_password,
        email=user_data.email,
        role="user",
    )

    created_user = user_helper.create(new_user)
    return created_user


@router.get("/search", summary="Admin - Tìm kiếm người dùng")
def search_users(
    q: str = Query("", description="Từ khoá tìm kiếm (name, username, email)"),
    role: Optional[str] = Query(None, description="Lọc theo role"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
):
    result = user_helper.search_users(
        search_text=q,
        role=role,
        page=page,
        page_size=page_size,
        sort=[("created_at", -1)],
    )
    # Serialize for JSON response
    result["data"] = [
        {
            "id": str(u.id),
            "name": u.name,
            "username": u.username,
            "email": u.email,
            "role": u.role,
        }
        for u in result["data"]
    ]
    return result