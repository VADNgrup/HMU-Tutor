from typing import Optional, List, Any, Dict
from helpers._mongo_base import MongoBaseHelper
from .db import mongo_db
from schemas.osce.schemas import User


class UserHelper(MongoBaseHelper[User]):
    SEARCH_FIELDS = ["name", "username", "email"]

    def __init__(self):
        super().__init__("Users", User, mongo_db)

    def get_by_username(self, username: str) -> Optional[User]:
        return self.get_one({"username": username})

    def get_by_email(self, email: str) -> Optional[User]:
        return self.get_one({"email": email})

    def search_users(
        self,
        search_text: str = "",
        role: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
        sort: List = None,
        **kwargs,
    ) -> Dict[str, Any]:
        """
        Admin search: text search on name/username/email with optional role filter.
        """
        filter_dict: Dict[str, Any] = {}
        if role:
            filter_dict["role"] = role
        return self.search(
            search_text=search_text,
            search_fields=self.SEARCH_FIELDS,
            filter_dict=filter_dict,
            page=page,
            page_size=page_size,
            sort=sort,
        )
