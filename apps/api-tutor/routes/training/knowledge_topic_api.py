from models.learning_irt import ContentStatus
from fastapi import APIRouter, Depends, Query, Response
from core.dependencies import require_role
from models.user import User, UserRole
from schemas.training.knowledge_topic import (
    KnowledgeTopicCreateRequest, KnowledgeTopicReplaceRequest,
    KnowledgeTopicDetailResponse, KnowledgeTopicListResponse,
)
from services.training import knowledge_topic_service as service

admin = require_role(UserRole.SYSTEM_ADMIN)
router = APIRouter(prefix="/api/v1/training/knowledge-topics", tags=["Training KnowledgeTopic"], dependencies=[Depends(admin)])

@router.post("/", response_model=KnowledgeTopicDetailResponse, status_code=201)
async def create(request: KnowledgeTopicCreateRequest, current_user: User = Depends(admin)):
    return await service.create(request, str(current_user.id))

@router.get("", response_model=KnowledgeTopicListResponse)
async def list(q: str | None = None, specialty_code: str | None = None,
               status: ContentStatus | None = None,
               offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100)):
    items, total = await service.list(q=q, specialty_code=specialty_code, status=status, offset=offset, limit=limit)
    return {"items": items, "total": total, "offset": offset, "limit": limit}

# @router.get("/graph")
# async def get_graph():
#     from services.training.topic_graph_service import TopicGraphService
#     graph = await TopicGraphService().load()
#     return {
#         "graph_version": graph.graph_version,
#         "topological_order": graph.topological_order,
#         "prerequisites": {code: sorted(values) for code, values in graph.prerequisites.items()},
#         "similars": {code: sorted(values) for code, values in graph.similars.items()},
#     }

@router.get("/{document_id}", response_model=KnowledgeTopicDetailResponse)
async def get_by_id(document_id: str):
    return await service.get_by_id(document_id)

@router.put("/{document_id}", response_model=KnowledgeTopicDetailResponse)
async def replace(document_id: str, request: KnowledgeTopicReplaceRequest):
    return await service.replace(document_id, request)

@router.delete("/{document_id}", status_code=204)
async def delete(document_id: str):
    await service.delete(document_id)
    return Response(status_code=204)
