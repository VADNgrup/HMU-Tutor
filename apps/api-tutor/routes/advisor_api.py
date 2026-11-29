import re

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask

from core.config import settings
from core.dependencies import get_current_user


router = APIRouter(prefix="/api/v1/advisor", tags=["Advisor"], dependencies=[Depends(get_current_user)])


@router.api_route("/{path:path}", methods=["GET", "POST", "PATCH", "DELETE"])
async def proxy_advisor(path: str, request: Request):
    # Forward only known endpoints, using the existing Tutor session cookie.
    routes = {
        "GET": r"sessions(?:/list|/[A-Za-z0-9_-]+/messages)?|documents",
        "POST": r"sessions|orchestrator/consult|search|agent/run",
        "PATCH": r"sessions/[A-Za-z0-9_-]+",
        "DELETE": r"sessions/[A-Za-z0-9_-]+",
    }
    if not re.fullmatch(routes[request.method], path):
        raise HTTPException(404, "Advisor endpoint not found")

    body = await request.body()
    client = httpx.AsyncClient(timeout=httpx.Timeout(300, connect=5))
    upstream_request = client.build_request(
        request.method,
        f"{settings.ADVISOR_API_URL.rstrip('/')}/api/v1/{path}",
        params=request.query_params.multi_items(),
        content=body,
        cookies={"session_id": request.cookies["session_id"]},
        headers={
            "content-type": request.headers.get("content-type", "application/json"),
            "accept": request.headers.get("accept", "application/json"),
            "accept-encoding": "identity",
        },
    )
    try:
        response = await client.send(upstream_request, stream=True)
    except httpx.HTTPError as error:
        await client.aclose()
        raise HTTPException(502, "Advisor service unavailable") from error

    async def close():
        await response.aclose()
        await client.aclose()

    async def stream():
        try:
            async for chunk in response.aiter_raw():
                yield chunk
        finally:
            await close()

    return StreamingResponse(
        stream(),
        status_code=response.status_code,
        headers={key: response.headers[key] for key in ("content-type", "cache-control") if key in response.headers}
        | {"X-Accel-Buffering": "no"},
        background=BackgroundTask(close),
    )
