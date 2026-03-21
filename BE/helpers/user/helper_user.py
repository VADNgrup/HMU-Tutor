from typing import Optional, List, Any, Dict
from .._mongo_base import BeanieBaseHelper
from models.user.user import User

class UserHelper(BeanieBaseHelper[User]):
    SEARCH_FIELDS = ["name", "username", "email"]

    def __init__(self):
        super().__init__(User)

    async def get_by_username(self, username: str) -> Optional[User]:
        return await self.get_one({"username": username})

    async def get_by_email(self, email: str) -> Optional[User]:
        return await self.get_one({"email": email})

    async def search_users(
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
        return await self.search(
            search_text=search_text,
            search_fields=self.SEARCH_FIELDS,
            filter_dict=filter_dict,
            page=page,
            page_size=page_size,
            sort=sort,
        )
