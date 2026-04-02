from fastapi import APIRouter, HTTPException, Query, Body, Depends
from typing import List, Optional
from core.dependencies import get_vote_throttler, get_post_create_throttler, get_comment_throttler, get_current_user_id

# Giả định schema comment
from schemas.forum.comment import CommentCreate, CommentUpdate 
from auth.jwt_bearer import JWTBearer
from auth.jwt_handler import decode_jwt
from models.forum.interaction import InteractionType
from service.Forum.comment_service import CommentService

router = APIRouter()
comment_service = CommentService()

def get_current_user_id(token: str = Depends(JWTBearer())) -> str:
    payload = decode_jwt(token)
    return payload.get("user_id")

@router.get("/post/{post_id}/comment")
async def get_comment_in_post(
    post_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(5, ge=1, le=50),
    user_id: str = Depends(get_current_user_id)
    ):
    return await comment_service.get_comments_by_post(post_id, page, page_size, user_id)

@router.post("/post/{post_id}/comment/")
async def create_new_comment(
    post_id: str,
    comment_data: CommentCreate = Body(...),
    user_id: str = Depends(get_comment_throttler)
    ):
    return await comment_service.create_comment(user_id, post_id, comment_data)

@router.put("/comment/{comment_id}")
async def update_comment(
    comment_id: str, 
    update_data: CommentUpdate = Body(...),
    user_id: str = Depends(get_current_user_id)
    ):
    return await comment_service.update_comment(user_id, comment_id, update_data)

@router.delete("/comment/{comment_id}")
async def delete_comment(comment_id: str, user_id: str = Depends(get_current_user_id)):
    return await comment_service.delete_comment(user_id, comment_id)

@router.post("/comment/{comment_id}/upvote")
async def upvote_comment(comment_id: str, user_id: str = Depends(get_vote_throttler)):
    return await comment_service.vote_comment(user_id, comment_id, InteractionType.UPVOTE)

@router.post("/comment/{comment_id}/downvote")
async def downvote_comment(comment_id: str, user_id: str = Depends(get_vote_throttler)):
    return await comment_service.vote_comment(user_id, comment_id, InteractionType.DOWNVOTE)




