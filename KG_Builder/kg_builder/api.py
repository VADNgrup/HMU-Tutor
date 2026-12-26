"""FastAPI endpoint cho vMEDTAS."""
from __future__ import annotations

import logging
import uuid
from typing import Optional

from fastapi import BackgroundTasks, FastAPI, HTTPException
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from .config import settings
from .pipeline import KGPipeline
from .models import ProcessResult

log = logging.getLogger(__name__)
app = FastAPI(title="vMEDTAS KG Builder", version="1.0.0")


class BuildRequest(BaseModel):
    minio_key: str = Field(..., description="Đường dẫn PDF trên MinIO")
    doc_id: Optional[str] = None
    title: Optional[str] = None
    specialty: Optional[str] = None
    year: Optional[int] = None
    async_mode: bool = False
    callback_url: Optional[str] = None  # optional webhook


class BuildResponse(BaseModel):
    doc_id: str
    status: str
    job_id: Optional[str] = None  # dùng để poll /api/v1/jobs/{job_id} khi async_mode
    result: Optional[dict] = None


_jobs: dict[str, dict] = {}


def _run(req: BuildRequest) -> ProcessResult:
    pipeline = KGPipeline(settings)
    try:
        return pipeline.process(
            req.minio_key,
            {
                "id": req.doc_id,
                "title": req.title,
                "specialty": req.specialty,
                "year": req.year,
            },
        )
    finally:
        pipeline.neo4j.close()


def _run_and_store(job_id: str, req: BuildRequest) -> None:
    _jobs[job_id] = {"status": "processing"}
    try:
        result = _run(req)
        _jobs[job_id] = {"status": "completed", "result": result.model_dump()}
    except Exception as exc:
        log.exception("Job %s failed", job_id)
        _jobs[job_id] = {"status": "failed", "error": str(exc)}


# ---------------------------------------------------------------------- #
@app.post("/api/v1/build", response_model=BuildResponse)
async def build(req: BuildRequest, bg: BackgroundTasks):
    if req.async_mode:
        job_id = str(uuid.uuid4())
        _jobs[job_id] = {"status": "queued"}
        bg.add_task(_run_and_store, job_id, req)
        return BuildResponse(doc_id=req.doc_id or job_id, status="queued", job_id=job_id)

    try:
        result = await run_in_threadpool(_run, req)
    except Exception as exc:
        log.exception("Processing failed")
        raise HTTPException(status_code=500, detail=str(exc))
    return BuildResponse(doc_id=result.doc_id, status="completed", result=result.model_dump())


@app.get("/api/v1/jobs/{job_id}")
def get_job(job_id: str):
    job = _jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


# ---------------------------------------------------------------------- #
# RAG
# ---------------------------------------------------------------------- #
class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, description="Câu hỏi tiếng Việt")
    doc_id: Optional[str] = Field(None, description="Chỉ tìm trong một tài liệu")
    top_k: Optional[int] = Field(None, ge=1, le=30)
    use_graph: bool = True
    retrieve_only: bool = Field(False, description="Chỉ trả các đoạn tìm được, không gọi LLM")


class RagIndexRequest(BaseModel):
    doc_id: Optional[str] = None
    force: bool = False
    recreate_index: bool = False


def _ask(req: AskRequest) -> dict:
    rag = settings.make_rag()
    try:
        if req.retrieve_only:
            ret = rag.retrieve(req.question, top_k=req.top_k, doc_id=req.doc_id, use_graph=req.use_graph)
            return {"question": req.question, "answer": None,
                    "sources": [dict(c.to_dict(max_text=None), ref=i) for i, c in enumerate(ret.chunks, 1)],
                    "graph_facts": [f.to_dict() for f in ret.facts], "concepts": ret.concepts}
        return rag.ask(req.question, top_k=req.top_k, doc_id=req.doc_id, use_graph=req.use_graph)
    finally:
        rag.close()


def _rag_index(req: RagIndexRequest) -> dict:
    rag = settings.make_rag()
    try:
        return rag.index(doc_id=req.doc_id, force=req.force, recreate_index=req.recreate_index)
    finally:
        rag.close()


@app.post("/api/v1/ask")
async def ask(req: AskRequest):
    try:
        return await run_in_threadpool(_ask, req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        log.exception("Ask failed")
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/v1/rag/index")
async def rag_index(req: RagIndexRequest):
    try:
        return await run_in_threadpool(_rag_index, req)
    except Exception as exc:
        log.exception("RAG index failed")
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/v1/rag/stats")
def rag_stats():
    rag = settings.make_rag()
    try:
        return rag.stats()
    finally:
        rag.close()


@app.get("/healthz")
def health():
    return {"status": "ok"}