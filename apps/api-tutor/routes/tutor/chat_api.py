from fastapi import APIRouter, Depends, Query, Response
from core.dependencies import get_current_user
from models import ConversationStatus, User
from schemas.tutor.chat import (
    ChatConversationCreateRequest,
    ChatConversationUpdateRequest,
    ChatConversationSummaryResponse,
    ChatConversationListResponse,
    ChatMessageResponse,
    ChatMessageListResponse,
)
from services.tutor.chat import chat_conversation_service as conversations
from services.tutor.chat import chat_message_service as messages
from runtime.dependencies import get_execution_orchestrator
from runtime.orchestrator import ExecutionOrchestrator
from schemas.tutor.chat import ChatTurnRequest, ChatTurnAcceptedResponse

router = APIRouter(prefix="/api/v1/tutor/conversations", tags=["Tutor Chat"])

@router.post("/", response_model=ChatConversationSummaryResponse, status_code=201)
async def create(
    request: ChatConversationCreateRequest,
    current_user: User = Depends(get_current_user)
):
    return await conversations.create(request, str(current_user.id))

@router.get("/", response_model=ChatConversationListResponse)
async def list(
    status: ConversationStatus | None = None,
    offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user)
):
    items, total = await conversations.list(
        str(current_user.id), status=status, offset=offset, limit=limit,
    )
    return {"items": items, "total": total, "offset": offset, "limit": limit}

@router.get("/{conversation_id}", response_model=ChatConversationSummaryResponse)
async def get_by_id(conversation_id: str, current_user: User = Depends(get_current_user)):
    return await conversations.get_by_id(conversation_id, str(current_user.id))

@router.patch("/{conversation_id}", response_model=ChatConversationSummaryResponse)
async def update(conversation_id: str, 
    request: ChatConversationUpdateRequest,
    current_user: User = Depends(get_current_user)
):
    return await conversations.update(conversation_id, request, str(current_user.id))

@router.delete("/{conversation_id}", status_code=204)
async def delete(
    conversation_id: str, 
    current_user: User = Depends(get_current_user)
):
    await conversations.delete(conversation_id, str(current_user.id))
    return Response(status_code=204)

@router.get("/{conversation_id}/messages", response_model=ChatMessageListResponse)
async def list_messages(
    conversation_id: str, 
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    after_sequence: int | None = Query(None, ge=0),
    include_superseded: bool = False,
    current_user: User = Depends(get_current_user)
):
    items, total = await messages.list(
        conversation_id, str(current_user.id), offset=offset, limit=limit,
        after_sequence=after_sequence, include_superseded=include_superseded,
    )
    return {
        "items": items, 
        "total": total, 
        "offset": offset, 
        "limit": limit,
        "next_sequence": items[-1].sequence if items and offset + len(items) < total else None,
    }

@router.get("/{conversation_id}/messages/{message_id}", response_model=ChatMessageResponse)
async def get_message(
    conversation_id: str,
    message_id: str,
    current_user: User = Depends(get_current_user)
):
    return await messages.get_by_id(conversation_id, message_id, str(current_user.id))

@router.post("/{conversation_id}/messages", response_model=ChatTurnAcceptedResponse, status_code=202)
async def send_message(
    conversation_id: str, 
    request: ChatTurnRequest,
    current_user: User = Depends(get_current_user),
    orchestrator: ExecutionOrchestrator = Depends(get_execution_orchestrator)
):
    return await messages.start_turn(conversation_id, request, str(current_user.id), orchestrator)

