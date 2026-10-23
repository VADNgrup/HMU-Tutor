import asyncio
from datetime import datetime, timezone
from beanie import PydanticObjectId
from beanie.odm.queries.update import UpdateResponse
from core.context import UnifiedContext
from models import TutorChatbotMessage, TutorChatbotConversation, ConversationStatus, MessageRole, MessageStatus, MessageType
from schemas.tutor.chat import ChatTurnRequest, ChatTurnAcceptedResponse
from services.tutor.chat.chat_conversation_service import (
    get_by_id as get_conversation,
    require_object_id,
    validate_pagination,
)
from fastapi import HTTPException

_turn_lock = asyncio.Lock()

async def start_turn(
    conversation_id: str, 
    request: ChatTurnRequest, 
    user_id: str,
    orchestrator
) -> ChatTurnAcceptedResponse:
    async with _turn_lock:
        conversation = await get_conversation(conversation_id, user_id)
        if request.message_type != MessageType.TEXT:
            raise HTTPException(status_code=422, detail="Only text messages are supported")
        
        existing = await TutorChatbotMessage.find_one({
            "conversation_id": conversation.id, 
            "user_id": conversation.user_id,
            "client_message_id": request.client_message_id,
        })

        if existing is not None:
            if existing.content != request.content or existing.message_type != request.message_type:
                raise HTTPException(status_code=409, detail="Client message ID already used for another message")
            
            assistant = await TutorChatbotMessage.find_one({
                "conversation_id": conversation.id, "parent_message_id": str(existing.id),
                "role": MessageRole.ASSISTANT,
            })
            if assistant is None or assistant.execution_id is None:
                raise HTTPException(status_code=409, detail="Turn was not started; use a new client message ID")
            
            return _accepted(conversation, existing, assistant)
        
        if conversation.status != ConversationStatus.ACTIVE:
            raise HTTPException(status_code=409, detail="Conversation is archived")
        
        pending = await TutorChatbotMessage.find_one({
            "conversation_id": conversation.id, "role": MessageRole.ASSISTANT,
            "status": {"$in": [MessageStatus.PENDING, MessageStatus.PROCESSING]},
        })
        if pending is not None:
            raise HTTPException(status_code=409, detail="A response is already being generated")
        
        allocated = await TutorChatbotConversation.find_one({
            "_id": conversation.id, 
            "user_id": conversation.user_id,
            "status": ConversationStatus.ACTIVE,
        }).update({"$inc": {"next_seq": 2}}, response_type=UpdateResponse.OLD_DOCUMENT)

        if allocated is None:
            raise HTTPException(status_code=409, detail="Conversation is no longer active")
        
        now = datetime.now(timezone.utc)
        user = TutorChatbotMessage(
            id=PydanticObjectId(), 
            conversation_id=conversation.id, 
            user_id=conversation.user_id,
            generation=allocated.generation, 
            sequence=allocated.next_seq, 
            role=MessageRole.USER,
            content=request.content, 
            client_message_id=request.client_message_id, 
            completed_at=now,
        )
        assistant = TutorChatbotMessage(
            conversation_id=conversation.id, 
            user_id=conversation.user_id,
            generation=allocated.generation, 
            sequence=allocated.next_seq + 1,
            role=MessageRole.ASSISTANT, 
            status=MessageStatus.PENDING,
            parent_message_id=str(user.id),
        )
        await user.insert()
        try:
            await assistant.insert()
        except BaseException:
            await user.delete()
            raise
        try:
            await TutorChatbotConversation.find_one({"_id": conversation.id}).update({
                "$inc": {"message_count": 2},
                "$set": {"last_message_preview": user.content[:160], 
                         "last_message_at": now, 
                         "updated_at": now},
            })
            execution = await orchestrator.start(
                context=UnifiedContext(
                    session_id=str(conversation.id), user_id=user_id,
                    user_message=request.content, active_capability="tutor_chat", action="chat",
                    metadata={"user_message_id": str(user.id), "assistant_message_id": str(assistant.id)},
                ),
                idempotency_key=f"tutor:{user_id}:{conversation.id}:{request.client_message_id}",
            )
            def on_done(task):
                if task.cancelled():
                    asyncio.create_task(set_status(str(assistant.id), MessageStatus.CANCELLED))

            execution.task.add_done_callback(on_done)
            await assistant.set({"execution_id": execution.execution_id})

        except BaseException:
            await set_status(str(assistant.id), MessageStatus.FAILED, error_code="START_FAILED", error_message="Could not start response")
            raise
        return _accepted(conversation, user, assistant)

def _accepted(conversation, user, assistant) -> ChatTurnAcceptedResponse:
    return ChatTurnAcceptedResponse(
        conversation_id=str(conversation.id), execution_id=assistant.execution_id,
        user_message_id=str(user.id), assistant_message_id=str(assistant.id),
        generation=assistant.generation, status=assistant.status,
    )

async def recent_history(conversation_id: str, user_id: str, before_sequence: int):
    answers = await TutorChatbotMessage.find({
        "conversation_id": require_object_id(conversation_id),
        "user_id": require_object_id(user_id), "sequence": {"$lt": before_sequence},
        "role": MessageRole.ASSISTANT, "status": MessageStatus.COMPLETED,
        "is_superseded": {"$ne": True},
    }).sort([("sequence", -1)]).limit(10).to_list()
    history = []
    for answer in reversed(answers):
        parent = await TutorChatbotMessage.find_one({
            "_id": require_object_id(answer.parent_message_id),
            "conversation_id": answer.conversation_id, "user_id": answer.user_id,
            "role": MessageRole.USER, "status": MessageStatus.COMPLETED,
            "sequence": {"$lt": answer.sequence},
        })
        if parent is not None:
            history.extend([
                {"role": "user", "content": parent.content},
                {"role": "assistant", "content": answer.content}])
    return history

async def set_status(message_id: str, status: MessageStatus, **values):
    allowed = [source for source in MessageStatus if source.can_transition_to(status) and source != status]
    now = datetime.now(timezone.utc)
    if status in {MessageStatus.COMPLETED, MessageStatus.FAILED, MessageStatus.CANCELLED}:
        values["completed_at"] = now

    return await TutorChatbotMessage.find_one({
        "_id": require_object_id(message_id), "role": MessageRole.ASSISTANT,
        "status": {"$in": allowed},
    }).update({"$set": {**values, "status": status, "updated_at": now}}, response_type=UpdateResponse.NEW_DOCUMENT)

async def complete_response(message_id: str, response):
    document = await set_status(
        message_id, MessageStatus.COMPLETED, content=response.content,
        model=response.model, usage=response.usage.model_dump(), finish_reason=response.finish_reason,
    )
    if document is None:
        raise RuntimeError("Assistant response is no longer processing")
    
    await TutorChatbotConversation.find_one({"_id": document.conversation_id}).update({
        "$set": {"last_message_preview": document.content[:160],
                 "last_message_at": document.completed_at, "updated_at": document.completed_at},
    })

    return document

async def list(conversation_id: str, user_id: str, *, offset: int = 0,
               limit: int = 50, after_sequence: int | None = None,
               include_superseded: bool = False):
    validate_pagination(offset, limit)
    if after_sequence is not None and after_sequence < 0:
        raise HTTPException(status_code=422, detail="Sequence must be non-negative")
    
    conversation = await get_conversation(conversation_id, user_id)
    query = {"conversation_id": conversation.id, "user_id": conversation.user_id}
    if not include_superseded:
        query["is_superseded"] = {"$ne": True}

    if after_sequence is not None:
        query["sequence"] = {"$gt": after_sequence}

    total = await TutorChatbotMessage.find(query).count()
    items = await TutorChatbotMessage.find(query).sort(
        [("sequence", 1)]
    ).skip(offset).limit(limit).to_list()

    return items, total

async def get_by_id(conversation_id: str, message_id: str,
                    user_id: str) -> TutorChatbotMessage:
    conversation = await get_conversation(conversation_id, user_id)
    document = await TutorChatbotMessage.find_one({
        "_id": require_object_id(message_id),
        "conversation_id": conversation.id,
        "user_id": conversation.user_id,
    })
    if document is None:
        raise HTTPException(status_code=404, detail="Message not found")
    
    return document
