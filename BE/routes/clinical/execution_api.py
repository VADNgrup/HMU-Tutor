import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse

from core.dependencies import get_current_user
from models.user import User
from runtime.dependencies import get_execution_manager
from runtime.execution_manager import ExecutionManager, ExecutionNotFoundError
from schemas.runtime.runtime import ExecutionResponse

router = APIRouter(prefix="/api/v1/executions", tags=["Executions"])


async def _owned_execution(execution_id: str, user: User, manager: ExecutionManager):
    execution = await manager.get(execution_id)
    if execution is None:
        raise HTTPException(status_code=404, detail="Execution not found")
    if execution.context.user_id != str(user.id):
        raise HTTPException(status_code=403, detail="Execution access denied")
    return execution


@router.get("/{execution_id}", response_model=ExecutionResponse)
async def get_execution(
    execution_id: str,
    current_user: User = Depends(get_current_user),
    manager: ExecutionManager = Depends(get_execution_manager),
):
    execution = await _owned_execution(execution_id, current_user, manager)
    return ExecutionResponse.model_validate(execution)


@router.post("/{execution_id}/cancel", response_model=ExecutionResponse)
async def cancel_execution(
    execution_id: str,
    current_user: User = Depends(get_current_user),
    manager: ExecutionManager = Depends(get_execution_manager),
):
    await _owned_execution(execution_id, current_user, manager)
    await manager.cancel(execution_id)
    return ExecutionResponse.model_validate(await manager.get(execution_id))


@router.get("/{execution_id}/events")
async def stream_execution(
    execution_id: str,
    after_seq: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    manager: ExecutionManager = Depends(get_execution_manager),
):
    await _owned_execution(execution_id, current_user, manager)

    async def events():
        try:
            async for event in manager.subscribe(execution_id, after_seq=after_seq):
                yield f"id: {event.seq}\ndata: {json.dumps(event.to_dict(), ensure_ascii=False)}\n\n"
        except ExecutionNotFoundError:
            return

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
