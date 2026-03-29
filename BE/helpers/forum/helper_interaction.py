from typing import Optional, List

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

    async def get_user_interactions(
        self,
        user_id: str,
        target_type: str,
        target_ids: List[str],
        interaction_types: List[InteractionType],
    ) -> List[Interaction]:
        if not target_ids:
            return []
        return await self.model_class.find({
            "user_id": user_id,
            "target_type": target_type,
            "target_id": {"$in": target_ids},
            "interaction_type": {"$in": interaction_types},
        }).to_list()
