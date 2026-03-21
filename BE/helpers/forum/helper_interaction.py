from typing import Optional

from helpers._mongo_base import BeanieBaseHelper
from models.forum.interaction import Interaction, InteractionType


class InteractionHelper(BeanieBaseHelper[Interaction]):
    def __init__(self):
        super().__init__(Interaction)

    async def get_user_interaction(self, user_id: str, target_type: str, target_id: str, action: str) -> Optional[Interaction]:
        return await self.get_one({
            "user_id": user_id,
            "target_type": target_type,
            "target_id": target_id,
            "interaction_type": action
        })
    
    async def get_vote_interaction(self, user_id: str, target_type: str, target_id: str) -> Optional[Interaction]:
        return await self.get_one({
            "user_id": user_id,
            "target_type": target_type,
            "target_id": target_id,
            "interaction_type": {"$in": [InteractionType.UPVOTE, InteractionType.DOWNVOTE]}
        })
