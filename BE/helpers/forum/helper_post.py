from typing import Optional, Dict, Any
import pymongo

from helpers._mongo_base import BeanieBaseHelper
from models.forum.post import Post


class PostHelper(BeanieBaseHelper[Post]):
    SEARCH_FIELDS = ["title", "content"]

    def __init__(self):
        super().__init__(Post)

    async def get_posts_with_filters(
        self,
        sort_type: str = "hot",
        search_text: str = None,
        tag: str = None,
        page: int = 1,
        page_size: int = 10
    ) -> Dict[str, Any]:
        filter_dict = {}
        if tag:
            filter_dict["tags"] = tag

        if sort_type == "new":
            sort_list = [("created_at", pymongo.DESCENDING)]
        elif sort_type == "top":
            sort_list = [("votes_count", pymongo.DESCENDING)]
        else:
            sort_list = [("votes_count", pymongo.DESCENDING), ("created_at", pymongo.DESCENDING)]

        return await self.search(
            search_text=search_text,
            search_fields=self.SEARCH_FIELDS,
            filter_dict=filter_dict,
            page=page,
            page_size=page_size,
            sort=sort_list
        )

    async def increment_counter(self, post_id: str, field: str, amount: int = 1):
        _id = self._ensure_objectid(post_id)
        await Post.find_one({"_id": _id}).update({"$inc": {field: amount}})
