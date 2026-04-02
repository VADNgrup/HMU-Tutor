from datetime import datetime
from typing import List
import base64
import zlib

from fastapi import HTTPException
from fastapi.responses import StreamingResponse

from helpers.notebook.helper_note import NotebookNoteHelper
from helpers.notebook.helper_file import NotebookFileHelper
from helpers.notebook.helper_chunk import NotebookChunkHelper
from models.notebook.note import NotebookNote
from models.notebook.file import NotebookFile
from models.notebook.file_chunk import NotebookFileChunk
from schemas.notebook.note import NotebookNoteCreate, NotebookNoteUpdate, NotebookNoteShare, NotebookFileUpload


class NotebookService:
    CHUNK_SIZE = 256 * 1024

    def __init__(self):
        self.note_helper = NotebookNoteHelper()
        self.file_helper = NotebookFileHelper()
        self.chunk_helper = NotebookChunkHelper()

    async def list_notes(self, user_id: str, search: str | None, page: int, page_size: int):
        return await self.note_helper.list_accessible_notes(user_id=user_id, search_text=search, page=page, page_size=page_size)

    async def get_note(self, user_id: str, note_id: str):
        note = await self.note_helper.get_by_id(note_id)
        if not note:
            raise HTTPException(status_code=404, detail='Note not found')

        shared = note.shared_with or []
        if note.owner_id != user_id and user_id not in shared and not note.is_public:
            raise HTTPException(status_code=403, detail='No permission to access this note')

        return note.model_dump()

    async def create_note(self, user_id: str, payload: NotebookNoteCreate):
        data = payload.model_dump()
        note = NotebookNote(
            owner_id=user_id,
            title=data.get('title') or 'Untitled',
            content=data.get('content') or '',
            tags=data.get('tags') or [],
            is_public=bool(data.get('is_public', False)),
            shared_with=[],
            file_ids=[],
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
        )
        created = await self.note_helper.create(note)
        return created.model_dump()

    async def update_note(self, user_id: str, note_id: str, payload: NotebookNoteUpdate):
        note = await self.note_helper.get_by_id(note_id)
        if not note:
            raise HTTPException(status_code=404, detail='Note not found')
        if note.owner_id != user_id:
            raise HTTPException(status_code=403, detail='Only owner can update note')

        update_data = payload.model_dump(exclude_unset=True)
        update_data['updated_at'] = datetime.utcnow()

        updated = await self.note_helper.update(note_id, update_data)
        return updated.model_dump() if updated else note.model_dump()

    async def delete_note(self, user_id: str, note_id: str):
        note = await self.note_helper.get_by_id(note_id)
        if not note:
            raise HTTPException(status_code=404, detail='Note not found')
        if note.owner_id != user_id:
            raise HTTPException(status_code=403, detail='Only owner can delete note')

        for file_id in note.file_ids or []:
            await self.delete_file(user_id, file_id)

        await self.note_helper.delete(note_id)
        return {'detail': 'Deleted note successfully'}

    async def share_note(self, user_id: str, note_id: str, payload: NotebookNoteShare):
        note = await self.note_helper.get_by_id(note_id)
        if not note:
            raise HTTPException(status_code=404, detail='Note not found')
        if note.owner_id != user_id:
            raise HTTPException(status_code=403, detail='Only owner can share note')

        update_data = {
            'shared_with': payload.user_ids,
            'updated_at': datetime.utcnow(),
        }
        if payload.is_public is not None:
            update_data['is_public'] = payload.is_public

        updated = await self.note_helper.update(note_id, update_data)
        return updated.model_dump() if updated else note.model_dump()

    async def list_files(self, user_id: str, note_id: str):
        note = await self.note_helper.get_by_id(note_id)
        if not note:
            raise HTTPException(status_code=404, detail='Note not found')

        shared = note.shared_with or []
        if note.owner_id != user_id and user_id not in shared and not note.is_public:
            raise HTTPException(status_code=403, detail='No permission to access this note files')

        files = await self.file_helper.list_by_note(note_id)
        return [f.model_dump() for f in files]

    async def upload_file(self, user_id: str, note_id: str, payload: NotebookFileUpload):
        note = await self.note_helper.get_by_id(note_id)
        if not note:
            raise HTTPException(status_code=404, detail='Note not found')
        if note.owner_id != user_id:
            raise HTTPException(status_code=403, detail='Only owner can upload files')

        try:
            binary_data = base64.b64decode(payload.content_base64)
        except Exception:
            raise HTTPException(status_code=400, detail='Invalid base64 file content')

        compressed = zlib.compress(binary_data, level=6)
        chunks: List[bytes] = [compressed[i:i + self.CHUNK_SIZE] for i in range(0, len(compressed), self.CHUNK_SIZE)]

        file_doc = NotebookFile(
            note_id=note_id,
            owner_id=user_id,
            file_name=payload.file_name,
            mime_type=payload.mime_type,
            original_size=len(binary_data),
            compressed_size=len(compressed),
            chunk_count=len(chunks),
            created_at=datetime.utcnow(),
        )
        created_file = await self.file_helper.create(file_doc)
        file_id = str(created_file.id)

        chunk_docs = [
            NotebookFileChunk(
                file_id=file_id,
                owner_id=user_id,
                chunk_index=idx,
                payload=chunk,
                created_at=datetime.utcnow(),
            )
            for idx, chunk in enumerate(chunks)
        ]
        await self.chunk_helper.create_many(chunk_docs)

        file_ids = note.file_ids or []
        if file_id not in file_ids:
            file_ids.append(file_id)
        await self.note_helper.update(note_id, {'file_ids': file_ids, 'updated_at': datetime.utcnow()})

        return created_file.model_dump()

    async def delete_file(self, user_id: str, file_id: str):
        file_doc = await self.file_helper.get_by_id(file_id)
        if not file_doc:
            raise HTTPException(status_code=404, detail='File not found')

        note = await self.note_helper.get_by_id(file_doc.note_id)
        if not note:
            raise HTTPException(status_code=404, detail='Parent note not found')
        if note.owner_id != user_id:
            raise HTTPException(status_code=403, detail='Only owner can delete file')

        await self.chunk_helper.delete_by_file(file_id)
        await self.file_helper.delete(file_id)

        file_ids = [fid for fid in (note.file_ids or []) if fid != file_id]
        await self.note_helper.update(file_doc.note_id, {'file_ids': file_ids, 'updated_at': datetime.utcnow()})

        return {'detail': 'Deleted file successfully'}

    async def download_file(self, user_id: str, file_id: str):
        file_doc = await self.file_helper.get_by_id(file_id)
        if not file_doc:
            raise HTTPException(status_code=404, detail='File not found')

        note = await self.note_helper.get_by_id(file_doc.note_id)
        if not note:
            raise HTTPException(status_code=404, detail='Parent note not found')

        shared = note.shared_with or []
        if note.owner_id != user_id and user_id not in shared and not note.is_public:
            raise HTTPException(status_code=403, detail='No permission to download file')

        chunks = await self.chunk_helper.list_by_file(file_id)
        if not chunks:
            raise HTTPException(status_code=404, detail='File chunks not found')

        merged = b''.join(chunk.payload for chunk in chunks)
        try:
            decompressed = zlib.decompress(merged)
        except Exception:
            raise HTTPException(status_code=500, detail='Could not decode file payload')

        from io import BytesIO
        stream = BytesIO(decompressed)
        headers = {'Content-Disposition': f'attachment; filename="{file_doc.file_name}"'}
        return StreamingResponse(stream, media_type=file_doc.mime_type or 'application/octet-stream', headers=headers)

    async def preview_file(self, user_id: str, file_id: str):
        file_doc = await self.file_helper.get_by_id(file_id)
        if not file_doc:
            raise HTTPException(status_code=404, detail='File not found')

        note = await self.note_helper.get_by_id(file_doc.note_id)
        if not note:
            raise HTTPException(status_code=404, detail='Parent note not found')

        shared = note.shared_with or []
        if note.owner_id != user_id and user_id not in shared and not note.is_public:
            raise HTTPException(status_code=403, detail='No permission to preview file')

        mime_type = (file_doc.mime_type or '').lower()
        if not (mime_type.startswith('image/') or mime_type == 'application/pdf'):
            raise HTTPException(status_code=400, detail='Preview only supports images and PDF')

        chunks = await self.chunk_helper.list_by_file(file_id)
        if not chunks:
            raise HTTPException(status_code=404, detail='File chunks not found')

        merged = b''.join(chunk.payload for chunk in chunks)
        try:
            decompressed = zlib.decompress(merged)
        except Exception:
            raise HTTPException(status_code=500, detail='Could not decode file payload')

        from io import BytesIO
        stream = BytesIO(decompressed)
        headers = {'Content-Disposition': f'inline; filename="{file_doc.file_name}"'}
        return StreamingResponse(stream, media_type=file_doc.mime_type or 'application/octet-stream', headers=headers)
