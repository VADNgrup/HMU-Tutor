from typing import Optional

from ._mongo_base import BeanieBaseHelper
from models.media_asset import MediaAsset


class MediaAssetHelper(BeanieBaseHelper[MediaAsset]):
    def __init__(self):
        super().__init__(MediaAsset)

    async def get_by_object_key(self, object_key: str) -> Optional[MediaAsset]:
        return await self.get_one({"object_key": object_key})
