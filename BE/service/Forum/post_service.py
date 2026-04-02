from fastapi import HTTPException
from datetime import datetime
from typing import Optional

from models.forum.post import Post
from models.forum.interaction import InteractionType
from helpers.forum.helper_post import PostHelper
from helpers.forum.helper_forum import ForumHelper
from helpers.forum.helper_interaction import InteractionHelper
from schemas.forum.post import PostCreate, PostUpdate


class PostService:
    def __init__(self):
        self.post_helper = PostHelper()
        self.forum_helper = ForumHelper()
        self.interaction_helper = InteractionHelper()
    
    async def get_posts(self, sort: str, search: str, tag: str, page: int, page_size: int, user_id: Optional[str] = None):
        results = await self.post_helper.get_posts_with_filters(
            sort_type=sort,
            search_text=search,
            tag=tag,
            page=page,
            page_size=page_size,
        )
        results["hot_tags_month"] = await self.post_helper.get_hot_tags(days=30, limit=10)
        results["hot_tags_year"] = await self.post_helper.get_hot_tags(days=365, limit=10)
        return results

        posts = result.get("data", [])
        if not user_id:
            result["data"] = [post.model_dump() for post in posts]
            return result

        post_ids = [str(post.id) for post in posts]
        interactions = await self.interaction_helper.get_user_interactions(
            user_id=user_id,
            target_type="post",
            target_ids=post_ids,
            interaction_types=[InteractionType.UPVOTE, InteractionType.DOWNVOTE, InteractionType.SAVE],
        )

        state_map = {pid: {"vote": None, "saved": False} for pid in post_ids}
        for inter in interactions:
            pid = inter.target_id
            if inter.interaction_type == InteractionType.SAVE:
                state_map[pid]["saved"] = True
            elif inter.interaction_type == InteractionType.UPVOTE:
                state_map[pid]["vote"] = "upvoted"
            elif inter.interaction_type == InteractionType.DOWNVOTE:
                state_map[pid]["vote"] = "downvoted"

        result["data"] = [
            {**post.model_dump(), "user_state": state_map.get(str(post.id), {"vote": None, "saved": False})}
            for post in posts
        ]
        return result

    async def get_post_detail(self, post_id: str, user_id: Optional[str] = None):
        post = await self.post_helper.get_by_id(post_id)
        if not post:
            raise HTTPException(status_code=404, detail="Bài viết không tồn tại")

        user_state = {"vote": None, "saved": False}
        if user_id:
            inters = await self.interaction_helper.get_user_interactions(
                user_id=user_id,
                target_type="post",
                target_ids=[post_id],
                interaction_types=[InteractionType.UPVOTE, InteractionType.DOWNVOTE, InteractionType.SAVE],
            )
            for inter in inters:
                if inter.interaction_type == InteractionType.SAVE:
                    user_state["saved"] = True
                elif inter.interaction_type == InteractionType.UPVOTE:
                    user_state["vote"] = "upvoted"
                elif inter.interaction_type == InteractionType.DOWNVOTE:
                    user_state["vote"] = "downvoted"

        return {**post.model_dump(), "user_state": user_state}

    async def create_post(self, user_id: str, post_data: PostCreate):
        data_dict = post_data.model_dump()

        data_dict["author_id"] = user_id
        data_dict["votes_count"] = 0
        data_dict["comments_count"] = 0
        data_dict["created_at"] = datetime.utcnow()
        data_dict.setdefault("tags", [])
        data_dict.setdefault("updated_at", None)

        new_post = Post(**data_dict)
        return await self.post_helper.create(new_post)

    async def update_post(self, user_id: str, post_id: str, update_data: PostUpdate):
        post = await self.post_helper.get_by_id(post_id)

        if not post:
            raise HTTPException(status_code=404, detail="Bài viết không tồn tại")

        if post.author_id != user_id:
            raise HTTPException(status_code=403, detail="Không có quyền chỉnh sửa bài viết")

        update_dict = update_data.model_dump(exclude_unset=True)
        if not update_dict:
            return post
        update_dict["updated_at"] = datetime.utcnow()
        return await self.post_helper.update(post_id, update_dict)
    
    async def delete_post(self, user_id: str, post_id: str):
        post = await self.post_helper.get_by_id(post_id)

        if not post:
            raise HTTPException(status_code=404, detail="Bài viết không tồn tại")

        if post.author_id != user_id:
            raise HTTPException(status_code=403, detail="Không có quyền xóa bài viết")
        
        await self.post_helper.delete(post_id)
        return {"detail" : "Xóa bài viết thành công"}
    
    async def vote_post(self, user_id: str, post_id: str, vote_type:InteractionType):
        return await self.forum_helper.handle_vote(
            user_id=user_id,
            target_type="post",
            target_id=post_id,
            vote_action=vote_type,
        )
    
    async def pin_post(self, user_id: str, post_id:str):
        await self.get_post_detail(post_id, user_id)
        return await self.post_helper.update(post_id, {"is_pinned": True})
    
    async def share_post(self, user_id: str, post_id: str):
        post = await self.get_post_detail(post_id, user_id)
        return {
            "detail": "Share link generated",
            "post_id": str(post.get("_id", post_id))
        }
