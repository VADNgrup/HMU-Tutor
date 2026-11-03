from fastapi import Depends, HTTPException

from auth.jwt_bearer import JWTBearer
from auth.jwt_handler import decode_jwt
from helpers import UserHelper
from models.enums import UserRole
from models.user import User

user_helper = UserHelper()


async def get_current_user(token: str = Depends(JWTBearer())) -> User:
    payload = decode_jwt(token)
    user_id = payload.get("user_id")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token")

    user = await user_helper.get_by_id(user_id)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="User is disabled")
    return user


def require_role(*roles: UserRole):
    async def check(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail="Not allowed")
        return user

    return check
