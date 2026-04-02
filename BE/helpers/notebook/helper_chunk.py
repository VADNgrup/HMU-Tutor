from typing import List

from helpers._mongo_base import BeanieBaseHelper
from models.notebook.file_chunk import NotebookFileChunk


class NotebookChunkHelper(BeanieBaseHelper[NotebookFileChunk]):
    def __init__(self):
        super().__init__(NotebookFileChunk)

    async def list_by_file(self, file_id: str) -> List[NotebookFileChunk]:
        return await self.get_all(filter_query={'file_id': file_id}, sort=[('chunk_index', 1)])

    async def delete_by_file(self, file_id: str):
        await NotebookFileChunk.find({'file_id': file_id}).delete()
