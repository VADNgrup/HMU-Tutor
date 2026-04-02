from auth.jwt_bearer import JWTBearer # Giả định bạn có hàm lấy token
from auth.jwt_handler import decode_jwt
from core.rate_limiter.throttler import (
    vote_throttler,
    post_create_throttler,
    comment_throttler,
)
from fastapi import Depends

def get_current_user_id(token: str = Depends(JWTBearer())) -> str:
    payload = decode_jwt(token)
    return payload.get("user_id")

def get_vote_throttler(user_id: str = Depends(vote_throttler)):
    return user_id

def get_post_create_throttler(user_id: str = Depends(post_create_throttler)):
    return user_id

def get_comment_throttler(user_id: str = Depends(comment_throttler)):
    return user_id