from typing import Any, Dict, Optional
from datetime import datetime

from helpers._mongo_base import BeanieBaseHelper
from models.notebook.note import NotebookNote


class NotebookNoteHelper(BeanieBaseHelper[NotebookNote]):
    SEARCH_FIELDS = ['title', 'content']

    def __init__(self):
        super().__init__(NotebookNote)

    async def list_accessible_notes(
        self,
        user_id: str,
        search_text: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Dict[str, Any]:
        filter_dict = {
            '$or': [
                {'owner_id': user_id},
                {'shared_with': user_id},
                {'is_public': True},
            ]
        }
        return await self.search(
            search_text=search_text,
            search_fields=self.SEARCH_FIELDS,
            filter_dict=filter_dict,
            page=page,
            page_size=page_size,
            sort=[('updated_at', -1), ('created_at', -1)],
        )

    async def touch_updated_at(self, note_id: str):
        await self.update(note_id, {'updated_at': datetime.utcnow()})
