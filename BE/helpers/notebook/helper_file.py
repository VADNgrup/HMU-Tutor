from typing import List

from helpers._mongo_base import BeanieBaseHelper
from models.notebook.file import NotebookFile


class NotebookFileHelper(BeanieBaseHelper[NotebookFile]):
    def __init__(self):
        super().__init__(NotebookFile)

    async def list_by_note(self, note_id: str) -> List[NotebookFile]:
        return await self.get_all(filter_query={'note_id': note_id}, sort=[('created_at', -1)])
