from fastapi import HTTPException
from datetime import datetime
from typing import Optional

from models.forum.comment import Comment
from models.forum.interaction import InteractionType
from helpers.forum.helper_comment import CommentHelper
from helpers.forum.helper_post import PostHelper
from helpers.forum.helper_forum import ForumHelper
from helpers.forum.helper_interaction import InteractionHelper
from schemas.forum.comment import CommentCreate, CommentUpdate


class CommentService:
    def __init__(self):
        self.comment_helper = CommentHelper()
        self.post_helper = PostHelper()
        self.forum_helper = ForumHelper()
        self.interaction_helper = InteractionHelper()

    async def get_comments_by_post(self, post_id: str, page: int, page_size: int, user_id: Optional[str]):
        post = await self.post_helper.get_by_id(post_id)
        if not post:
            raise HTTPException(status_code=404, detail="Bài viết không tồn tại")

        result = await self.comment_helper.get_comments_by_post(post_id, page, page_size)
        comments = result.get("data", [])

        if not user_id:
            result["data"] = [c.model_dump() for c in comments]
            return result

        comment_ids = [str(c.id) for c in comments]
        interactions = await self.interaction_helper.get_user_interactions(
            user_id=user_id,
            target_type="comment",
            target_ids=comment_ids,
            interaction_types=[InteractionType.UPVOTE, InteractionType.DOWNVOTE],
        )

        state_map = {cid: {"vote": None} for cid in comment_ids}
        for inter in interactions:
            cid = inter.target_id
            if inter.interaction_type == InteractionType.UPVOTE:
                state_map[cid]["vote"] = "upvoted"
            elif inter.interaction_type == InteractionType.DOWNVOTE:
                state_map[cid]["vote"] = "downvoted"

        result["data"] = [
            {**c.model_dump(), "user_state": state_map.get(str(c.id), {"vote": None})}
            for c in comments
        ]
        return result

    async def create_comment(self, user_id: str, post_id: str, comment_data: CommentCreate):
        data = comment_data.model_dump()
        data["author_id"] = user_id
        data["post_id"] = post_id
        data["votes_count"] = 0
        data["created_at"] = datetime.utcnow()
        data.setdefault("updated_at", None)
        new_comment = Comment(**data)
        return await self.forum_helper.create_comment_and_update_post(post_id, new_comment)

    async def update_comment(self, user_id: str, comment_id: str, update_data: CommentUpdate):
        comment = await self.comment_helper.get_by_id(comment_id)
        if not comment:
            raise HTTPException(status_code=404, detail="Bình luận không tồn tại")

        if comment.author_id != user_id:
            raise HTTPException(status_code=403, detail="Bạn không có quyền chỉnh sửa bình luận")
        update_dict = update_data.model_dump(exclude_unset=True)
        if not update_dict:
            return comment
        update_dict["updated_at"] = datetime.utcnow()
        return await self.comment_helper.update(comment_id, update_dict)

    async def delete_comment(self, user_id: str, comment_id: str):
        comment = await self.comment_helper.get_by_id(comment_id)
        if not comment:
            raise HTTPException(status_code=404, detail="Bình luận không tồn tại")

        if comment.author_id != user_id:
            raise HTTPException(status_code=403, detail="Bạn không có quyền chỉnh sửa bình luận")

        await self.comment_helper.delete(comment_id)
        return {"detail": "Đã xóa bình luận"}

    async def vote_comment(self, user_id: str, comment_id: str, vote_type: InteractionType):
        return await self.forum_helper.handle_vote(
            user_id=user_id,
            target_type="comment",
            target_id=comment_id,
            vote_action=vote_type,
        )

    async def save_comment(self, user_id: str, comment_id: str):
        # Không sử dụng vì comment không có save toggle theo yêu cầu
        raise HTTPException(status_code=400, detail="Save comment is not supported")
