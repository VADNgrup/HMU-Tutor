from typing import Optional

from fastapi import APIRouter, Query, Body, Depends

from core.dependencies import get_current_user_id
from schemas.notebook.note import NotebookNoteCreate, NotebookNoteUpdate, NotebookNoteShare, NotebookFileUpload
from service.Notebook.notebook_service import NotebookService


router = APIRouter()
notebook_service = NotebookService()


@router.get('/notes')
async def list_notes(
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user_id: str = Depends(get_current_user_id),
):
    return await notebook_service.list_notes(user_id=user_id, search=search, page=page, page_size=page_size)


@router.post('/notes')
async def create_note(
    payload: NotebookNoteCreate = Body(...),
    user_id: str = Depends(get_current_user_id),
):
    return await notebook_service.create_note(user_id=user_id, payload=payload)


@router.get('/notes/{note_id}')
async def get_note(note_id: str, user_id: str = Depends(get_current_user_id)):
    return await notebook_service.get_note(user_id=user_id, note_id=note_id)


@router.put('/notes/{note_id}')
async def update_note(
    note_id: str,
    payload: NotebookNoteUpdate = Body(...),
    user_id: str = Depends(get_current_user_id),
):
    return await notebook_service.update_note(user_id=user_id, note_id=note_id, payload=payload)


@router.delete('/notes/{note_id}')
async def delete_note(note_id: str, user_id: str = Depends(get_current_user_id)):
    return await notebook_service.delete_note(user_id=user_id, note_id=note_id)


@router.post('/notes/{note_id}/share')
async def share_note(
    note_id: str,
    payload: NotebookNoteShare = Body(...),
    user_id: str = Depends(get_current_user_id),
):
    return await notebook_service.share_note(user_id=user_id, note_id=note_id, payload=payload)


@router.get('/notes/{note_id}/files')
async def list_files(note_id: str, user_id: str = Depends(get_current_user_id)):
    return await notebook_service.list_files(user_id=user_id, note_id=note_id)


@router.post('/notes/{note_id}/files')
async def upload_file(
    note_id: str,
    payload: NotebookFileUpload = Body(...),
    user_id: str = Depends(get_current_user_id),
):
    return await notebook_service.upload_file(user_id=user_id, note_id=note_id, payload=payload)


@router.delete('/files/{file_id}')
async def delete_file(file_id: str, user_id: str = Depends(get_current_user_id)):
    return await notebook_service.delete_file(user_id=user_id, file_id=file_id)


@router.get('/files/{file_id}/download')
async def download_file(file_id: str, user_id: str = Depends(get_current_user_id)):
    return await notebook_service.download_file(user_id=user_id, file_id=file_id)


@router.get('/files/{file_id}/preview')
async def preview_file(file_id: str, user_id: str = Depends(get_current_user_id)):
    return await notebook_service.preview_file(user_id=user_id, file_id=file_id)
