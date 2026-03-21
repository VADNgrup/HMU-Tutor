import pymongo
from typing import Dict, Any

from helpers._mongo_base import BeanieBaseHelper
from models.forum.comment import Comment


class CommentHelper(BeanieBaseHelper[Comment]):
    def __init__(self):
        super().__init__(Comment)

    async def get_comments_by_post(self, post_id: str, page: int = 1, page_size: int = 5) -> Dict[str, Any]:
        return await self.get_list_page(
            filter_dict={"post_id": post_id},
            page=page,
            page_size=page_size,
            sort=[("votes_count", pymongo.DESCENDING)]
        )

    async def increment_counter(self, comment_id: str, field: str, amount: int = 1):
        _id = self._ensure_objectid(comment_id)
        await Comment.find_one({"_id": _id}).update({"$inc": {field: amount}})
