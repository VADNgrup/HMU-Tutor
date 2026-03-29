from typing import Dict
from datetime import datetime

from models.forum.interaction import Interaction, InteractionType
from models.forum.comment import Comment
from helpers.forum.helper_post import PostHelper
from helpers.forum.helper_comment import CommentHelper
from helpers.forum.helper_interaction import InteractionHelper
from fastapi import HTTPException


class ForumHelper:
    @staticmethod
    async def handle_vote(user_id: str, target_type: str, target_id: str, vote_action: InteractionType) -> Dict:
        interaction_helper = InteractionHelper()
        
        if target_type == "post":
            target_helper = PostHelper()
        elif target_type == "comment":
            target_helper = CommentHelper()
        else:
            raise HTTPException(status_code=400, detail="Target type không hợp lệ")
            
        target_obj = await target_helper.get_by_id(target_id)
        if not target_obj:
            raise HTTPException(status_code=404, detail=f"{target_type.capitalize()} not found")

        existing_vote = await interaction_helper.get_vote_interaction(user_id, target_type, target_id)
        score_change = 0
        current_state = None

        if existing_vote:
            if existing_vote.interaction_type == vote_action:
                await interaction_helper.delete(existing_vote.id)
                score_change = -1 if vote_action == InteractionType.UPVOTE else 1
                current_state = "neutral"
            else:
                await interaction_helper.update(
                    existing_vote.id, 
                    {"interaction_type": vote_action, "updated_at": datetime.utcnow()}
                )
                score_change = 2 if vote_action == InteractionType.UPVOTE else -2
                current_state = vote_action
        else:
            new_vote = Interaction(
                user_id=user_id,
                target_type=target_type,
                target_id=target_id,
                interaction_type=vote_action,
                created_at=datetime.utcnow()
            )
            await interaction_helper.create(new_vote)
            score_change = 1 if vote_action == InteractionType.UPVOTE else -1
            current_state = vote_action

        await target_helper.increment_counter(target_id, "votes_count", score_change)

        return {
            "target_id": target_id,
            "current_state": current_state,
            "score_change": score_change
        }

    @staticmethod
    async def handle_save(user_id: str, target_type: str, target_id: str) -> Dict:
        """
        Toggle save cho bài viết:
        - Nếu đã lưu -> gỡ lưu.
        - Nếu chưa lưu -> thêm bản ghi SAVE.
        Không thay đổi vote count; chỉ ghi/ghi đè Interaction SAVE.
        """
        interaction_helper = InteractionHelper()

        if target_type != "post":
            raise HTTPException(status_code=400, detail="Chỉ hỗ trợ lưu bài viết")

        target_helper = PostHelper()

        target_obj = await target_helper.get_by_id(target_id)
        if not target_obj:
            raise HTTPException(status_code=404, detail=f"{target_type.capitalize()} not found")

        existing = await interaction_helper.get_user_interaction(
            user_id=user_id,
            target_type=target_type,
            target_id=target_id,
            action=InteractionType.SAVE,
        )

        if existing:
            await interaction_helper.delete(existing.id)
            current_state = "unsaved"
        else:
            new_save = Interaction(
                user_id=user_id,
                target_type=target_type,
                target_id=target_id,
                interaction_type=InteractionType.SAVE,
                created_at=datetime.utcnow(),
            )
            await interaction_helper.create(new_save)
            current_state = "saved"

        return {
            "target_id": target_id,
            "current_state": current_state,
        }

    @staticmethod
    async def create_comment_and_update_post(post_id: str, comment_data: dict) -> Comment:
        post_helper = PostHelper()
        comment_helper = CommentHelper()
        
        post = await post_helper.get_by_id(post_id)
        if not post:
            raise HTTPException(status_code=404, detail="Post not found")
            
        if isinstance(comment_data, Comment):
            new_comment = comment_data
            new_comment.post_id = post_id
        else:
            comment_data["post_id"] = post_id
            new_comment = Comment(**comment_data)
        saved_comment = await comment_helper.create(new_comment)
        
        await post_helper.increment_counter(post_id, "comments_count", 1)
        
        return saved_comment
