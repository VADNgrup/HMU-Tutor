from fastapi import APIRouter, HTTPException, Query, Body, Depends
from typing import List, Optional
import inspect

from schemas.forum.post import PostCreate, PostUpdate
# from auth.jwt_bearer import JWTBearer # Giả định bạn có hàm lấy token
# from auth.jwt_handler import decode_jwt
from models.forum.interaction import InteractionType
from service.Forum.post_service import PostService
from core.dependencies import get_vote_throttler, get_post_create_throttler, get_current_user_id

router = APIRouter(prefix="/posts")
post_service = PostService()

# def get_current_user_id(token: str = Depends(JWTBearer())) -> str:
#     payload = decode_jwt(token)
#     return payload.get("user_id")

@router.get("/")
async def get_all_posts(
    sort: Optional[str] = Query("hot", regex="^(hot|new|top)$"),
    search: Optional[str] = Query(None, min_length=2),
    tag: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(5, ge=1, le=50),
    user_id: str = Depends(get_current_user_id)
):
    return await post_service.get_posts(sort, search, tag, page, page_size, user_id)

@router.get("/{post_id}")
async def get_single_post(post_id: str, user_id: str = Depends(get_current_user_id)):
    return await post_service.get_post_detail(post_id, user_id)

@router.post("/")
async def create_new_post(
    post_data: PostCreate = Body(...), 
    user_id: str = Depends(get_post_create_throttler)
):
    return await post_service.create_post(user_id, post_data)

@router.put("/{post_id}")
async def update_post(
    post_id: str, 
    post_data: PostUpdate = Body(...), 
    user_id: str = Depends(get_current_user_id)
):
    return await post_service.update_post(user_id, post_id, post_data)

@router.delete("/{post_id}")
async def delete_post(post_id: str, user_id: str = Depends(get_current_user_id)):
    return await post_service.delete_post(user_id, post_id)

# @router.patch("/{post_id}/pin")
# async def pin_post(post_id: str, user_id: str = Depends(get_current_user_id)):
#     return await post_service.pin_post(user_id, post_id)

@router.post("/{post_id}/upvote")
async def upvote_post(post_id: str, user_id: str = Depends(get_current_user_id)):
    result = await post_service.vote_post(user_id, post_id, InteractionType.UPVOTE)
    if inspect.iscoroutine(result):
        result = await result
    return result

@router.post("/{post_id}/downvote")
async def downvote_post(post_id: str, user_id: str = Depends(get_current_user_id)):
    result = await post_service.vote_post(user_id, post_id, InteractionType.DOWNVOTE)
    if inspect.iscoroutine(result):
        result = await result
    return result

@router.post("/{post_id}/save")
async def save_post(post_id: str, user_id: str = Depends(get_current_user_id)):
    return await post_service.save_post(user_id, post_id)