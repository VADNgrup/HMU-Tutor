from datetime import datetime, timezone
from beanie import PydanticObjectId
from beanie.odm.queries.update import UpdateResponse
from core.objectid import parse_object_id
from models import ConversationStatus, TutorChatbotConversation
from schemas.tutor.chat import ChatConversationCreateRequest, ChatConversationUpdateRequest
from fastapi import HTTPException

def require_object_id(value: str) -> PydanticObjectId:
    oid = parse_object_id(value)
    if oid is None:
        raise HTTPException(status_code=422, detail="Invalid ObjectId format")
    return oid

def validate_pagination(offset: int, limit: int) -> None:
    if offset < 0 or limit < 1:
        raise HTTPException(status_code=422, detail="Offset must be non-negative and limit must be positive")

async def create(request: ChatConversationCreateRequest, user_id: str) -> TutorChatbotConversation:
    document = TutorChatbotConversation(
        user_id=require_object_id(user_id),
        **request.model_dump(exclude_none=True),
    )
    await document.insert()
    return document

async def list(user_id: str, *, status: ConversationStatus | None = None,
               offset: int = 0, limit: int = 20):
    validate_pagination(offset, limit)
    query = {
        "user_id": require_object_id(user_id),
        "status": {"$ne": ConversationStatus.DELETED},
    }
    if status is not None:
        if status == ConversationStatus.DELETED:
            raise HTTPException(status_code=422, detail="Deleted conversations cannot be listed")
        query["status"] = status
    total = await TutorChatbotConversation.find(query).count()
    items = await TutorChatbotConversation.find(query).sort(
        [("updated_at", -1), ("created_at", -1), ("_id", -1)]
    ).skip(offset).limit(limit).to_list()
    return items, total

async def get_by_id(conversation_id: str, user_id: str) -> TutorChatbotConversation:
    document = await TutorChatbotConversation.find_one({
        "_id": require_object_id(conversation_id),
        "user_id": require_object_id(user_id),
        "status": {"$ne": ConversationStatus.DELETED},
    })
    if document is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return document

async def update(
    conversation_id: str, 
    request: ChatConversationUpdateRequest,
    user_id: str
) -> TutorChatbotConversation:
    document = await TutorChatbotConversation.find_one({
        "_id": require_object_id(conversation_id),
        "user_id": require_object_id(user_id),
        "status": {"$ne": ConversationStatus.DELETED},
    }).update(
        {"$set": {
            **request.model_dump(exclude_unset=True, exclude_none=True),
            "updated_at": datetime.now(timezone.utc),
        }},
        response_type=UpdateResponse.NEW_DOCUMENT,
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return document

async def delete(conversation_id: str, user_id: str) -> None:
    result = await TutorChatbotConversation.find_one({
        "_id": require_object_id(conversation_id),
        "user_id": require_object_id(user_id),
        "status": {"$ne": ConversationStatus.DELETED},
    }).update({"$set": {
        "status": ConversationStatus.DELETED,
        "updated_at": datetime.now(timezone.utc),
    }})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
