from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime
from database.schemas import BaseDocument
from enum import Enum
from beanie import Document


class InteractionType(str, Enum):
    UPVOTE = "upvote"
    DOWNVOTE = "downvote"
    SAVE = "save"
    SHARE = "share"

class Interaction(Document):
    user_id: str
    target_type: str
    target_id: str
    interaction_type: InteractionType
    created_at: datetime  

    class Settings:
        name = "Interactions"