from typing import Optional, List, Any, Dict

from fastapi import Depends
from .._mongo_base import BeanieBaseHelper
from models.user import User

from auth.jwt_bearer import JWTBearer
from auth.jwt_handler import decode_jwt

class UserHelper(BeanieBaseHelper[User]):
    SEARCH_FIELDS = ["full_name", "code", "email"]

    def __init__(self):
        super().__init__(User)

    async def get_by_username(self, username: str) -> Optional[User]:
        return await self.get_one({"username": username})

    async def get_by_code(self, code: str) -> Optional[User]:
        return await self.get_one({"code": code})

    async def get_by_email(self, email: str) -> Optional[User]:
        return await self.get_one({"email": email})

    async def get_by_google_sub(self, google_sub: str) -> Optional[User]:
        return await self.get_one({"google_sub": google_sub})

    async def search_users(
        self,
        search_text: str = "",
        role: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
        sort: List = None,
        **kwargs,
    ) -> Dict[str, Any]:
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
    
    
