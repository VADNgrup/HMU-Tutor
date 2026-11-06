from fastapi import Depends, HTTPException, status
from auth.jwt_bearer import JWTBearer
from auth.jwt_handler import decode_jwt

from helpers.user.helper_user import UserHelper

user_helper = UserHelper()

async def require_admin(token: str = Depends(JWTBearer())):
    payload = decode_jwt(token)
    username = payload.get("user_id")

    if not username:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user = await user_helper.get_by_username(username)

    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    if getattr(user, "role", "") != "admin":
        raise HTTPException(status_code=403, detail="Admin privilege required")
    
    return user

async def require_admin_or_teacher(token: str = Depends(JWTBearer())):
    payload = decode_jwt(token)
    username = payload.get("user_id")

    if not username:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user = await user_helper.get_by_username(username)

    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    role = getattr(user, "role", "")
    if role not in ("admin", "teacher"): 
        raise HTTPException(status_code=403, detail="Admin or teacher privilege required")
    return user

