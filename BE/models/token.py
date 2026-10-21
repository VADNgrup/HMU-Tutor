from datetime import datetime
from typing import Annotated
from beanie import Document, Indexed
from beanie import PydanticObjectId

class RefreshToken(Document):
    token: Annotated[str, Indexed(unique=True)]
    user_id: PydanticObjectId
    expires_at: datetime
    is_revoked: bool = False

    class Settings:
        name = "refresh_tokens"
