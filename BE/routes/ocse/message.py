from fastapi import APIRouter, Body
from typing import List

from models.osce.message import Message
from schemas.osce.message import MessageCreate, MessageResponse
from helpers.osce.helper_message import MessageHelper

messageHelper = MessageHelper()
router = APIRouter()

@router.post("/", response_model=MessageResponse)
async def send_message(msg_data: MessageCreate = Body(...)):
    new_message = Message(**msg_data.model_dump())
    created_message = await messageHelper.create(new_message)
    return created_message

@router.get("/history/{session_id}/{station_id}", response_model=List[MessageResponse])
async def get_chat_history(session_id: str, station_id: str):
    messages = await messageHelper.retrieve_chat_history(session_id, station_id)
    return messages