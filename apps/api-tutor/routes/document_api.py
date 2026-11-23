import json
import urllib.parse
from io import BytesIO
from typing import List, Optional
from uuid import uuid4
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import PlainTextResponse, Response
from starlette.concurrency import run_in_threadpool

from core.config import settings
from core.dependencies import get_current_user, require_role
from models.user import User, UserRole
from models.knowledge_document import KnowledgeDocument, DocumentCategory, DocumentIngestionStatus
from routes.image_api import get_minio
from services.document_parser import (
    convert_document_to_markdown_and_images,
    chunk_markdown,
    chunks_to_jsonl_bytes,
)

router = APIRouter(prefix="/api/v1/documents", tags=["Knowledge Documents"])

ALLOWED_DOC_TYPES = {
    "application/pdf",
    "text/plain",
    "text/markdown",
    "application/octet-stream",
}
MAX_DOC_SIZE = 50 * 1024 * 1024


async def process_document_background(
    doc_id: str,
    file_data: bytes,
    filename: str,
    mime_type: str,
):
    bucket = settings.MINIO_BUCKET
    md_path = f"documents/{doc_id}/content.md"
    chunks_path = f"documents/{doc_id}/chunks.jsonl"

    def store_file(path: str, content_bytes: bytes, content_type: str):
        client = get_minio()
        client.put_object(
            bucket,
            path,
            BytesIO(content_bytes),
            len(content_bytes),
            content_type=content_type,
        )

    try:
        md_text, extracted_images = await run_in_threadpool(
            convert_document_to_markdown_and_images,
            file_data,
            filename,
            mime_type,
            doc_id,
        )
        md_bytes = md_text.encode("utf-8")
        await run_in_threadpool(store_file, md_path, md_bytes, "text/markdown; charset=utf-8")

        for img in extracted_images:
            await run_in_threadpool(
                store_file,
                img["minio_path"],
                img["image_bytes"],
                img.get("mime_type", "image/png"),
            )

        chunks = chunk_markdown(md_text, doc_id, extracted_images)
        jsonl_bytes = chunks_to_jsonl_bytes(chunks)
        await run_in_threadpool(store_file, chunks_path, jsonl_bytes, "application/x-ndjson; charset=utf-8")

        doc = await KnowledgeDocument.get(doc_id)
        if doc:
            doc.markdown_file_path = md_path
            doc.markdown_char_count = len(md_text)
            doc.chunks_file_path = chunks_path
            doc.total_chunks = len(chunks)
            doc.status.indexed_chatbot = True
            doc.status.error_message = None
            doc.updated_at = datetime.now(timezone.utc)
            await doc.save()
    except Exception as e:
        doc = await KnowledgeDocument.get(doc_id)
        if doc:
            doc.status.indexed_chatbot = False
            doc.status.error_message = str(e)
            doc.updated_at = datetime.now(timezone.utc)
            await doc.save()


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_and_convert_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    space_id: str = Form(...),
    space_name: str = Form(...),
    title: str = Form(...),
    category: DocumentCategory = Form(DocumentCategory.GIAO_TRINH),
    publisher: Optional[str] = Form(None),
    year: Optional[int] = Form(None),
    topic_codes: Optional[str] = Form(None),
    current_user: User = Depends(require_role(UserRole.TEACHER)),
):
    data = await file.read(MAX_DOC_SIZE + 1)
    if not data or len(data) > MAX_DOC_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Tệp tài liệu không được rỗng và kích thước tối đa 50MB",
        )

    parsed_topic_codes: list[str] = []
    if topic_codes:
        import json
        try:
            val = json.loads(topic_codes)
            if isinstance(val, list):
                parsed_topic_codes = [str(item).strip() for item in val if str(item).strip()]
            elif isinstance(val, str):
                parsed_topic_codes = [c.strip() for c in val.split(",") if c.strip()]
        except Exception:
            parsed_topic_codes = [c.strip() for c in topic_codes.split(",") if c.strip()]

    clean_filename = file.filename or "original.pdf"
    doc_uuid = uuid4().hex
    raw_path = f"documents/{doc_uuid}/{clean_filename}"

    bucket = settings.MINIO_BUCKET

    def store_raw():
        client = get_minio()
        if not client.bucket_exists(bucket):
            client.make_bucket(bucket)
        client.put_object(
            bucket,
            raw_path,
            BytesIO(data),
            len(data),
            content_type=file.content_type or "application/pdf",
        )

    try:
        await run_in_threadpool(store_raw)
        uploaded_minio = True
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi khi lưu tệp gốc lên MinIO: {str(e)}",
        )

    doc_record = KnowledgeDocument(
        id=doc_uuid,
        space_id=space_id,
        space_name=space_name,
        title=title,
        category=category,
        publisher=publisher,
        year=year,
        topic_codes=parsed_topic_codes,
        raw_file_name=clean_filename,
        raw_file_path=raw_path,
        raw_file_size=len(data),
        raw_content_type=file.content_type or "application/pdf",
        markdown_file_path=None,
        markdown_char_count=0,
        chunks_file_path=None,
        total_chunks=0,
        status=DocumentIngestionStatus(
            uploaded_minio=True,
            indexed_chatbot=False,
            synced_kg=False,
            error_message=None,
        ),
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )
    await doc_record.insert()

    background_tasks.add_task(
        process_document_background,
        doc_uuid,
        data,
        clean_filename,
        file.content_type or "application/pdf",
    )

    return {
        "id": str(doc_record.id),
        "title": doc_record.title,
        "space_id": doc_record.space_id,
        "space_name": doc_record.space_name,
        "topic_codes": doc_record.topic_codes,
        "status": doc_record.status.model_dump(),
        "raw_file_path": doc_record.raw_file_path,
        "markdown_file_path": doc_record.markdown_file_path,
        "markdown_char_count": doc_record.markdown_char_count,
        "chunks_file_path": doc_record.chunks_file_path,
        "total_chunks": doc_record.total_chunks,
    }


@router.get("", response_model=List[KnowledgeDocument])
async def list_documents(
    space_id: Optional[str] = Query(None),
    category: Optional[DocumentCategory] = Query(None),
    topic_code: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
):
    query = {}
    if space_id and space_id != "ALL":
        query["space_id"] = space_id
    if category and category != "ALL":
        query["category"] = category
    if topic_code and topic_code != "ALL":
        query["topic_codes"] = topic_code
    return await KnowledgeDocument.find(query).sort("-created_at").to_list()


@router.get("/search")
async def search_document_chunks(
    query: str = Query(..., min_length=1),
    space_id: Optional[str] = Query(None),
    category: Optional[DocumentCategory] = Query(None),
    limit: int = Query(5, ge=1, le=20),
):
    doc_filter = {}
    if space_id and space_id != "ALL":
        doc_filter["space_id"] = space_id
    if category and category != "ALL":
        doc_filter["category"] = category
    doc_filter["chunks_file_path"] = {"$ne": None}

    matched_docs = await KnowledgeDocument.find(doc_filter).to_list()
    if not matched_docs:
        return []

    def execute_search():
        client = get_minio()
        bucket = settings.MINIO_BUCKET
        query_words = [w.lower() for w in query.split() if len(w) > 1]
        all_matches = []

        for doc in matched_docs:
            if not doc.chunks_file_path:
                continue
            try:
                res = client.get_object(bucket, doc.chunks_file_path)
                try:
                    lines = res.read().decode("utf-8").splitlines()
                finally:
                    res.close()
                    res.release_conn()

                for line in lines:
                    if not line.strip():
                        continue
                    chunk = json.loads(line)
                    header = chunk.get("header", "")
                    content = chunk.get("content", "")
                    header_lower = header.lower()
                    content_lower = content.lower()

                    score = 0.0
                    for word in query_words:
                        if word in header_lower:
                            score += 3.0
                        if word in content_lower:
                            score += 1.0

                    if score > 0:
                        all_matches.append({
                            "chunk_id": chunk.get("chunk_id"),
                            "document_id": str(doc.id),
                            "document_title": doc.title,
                            "space_id": doc.space_id,
                            "space_name": doc.space_name,
                            "header": header,
                            "section_title": header,
                            "page_number": chunk.get("page_number", 1),
                            "images": chunk.get("images", []),
                            "content": content,
                            "score": score,
                        })
            except Exception:
                continue

        all_matches.sort(key=lambda x: x["score"], reverse=True)
        return all_matches[:limit]

    return await run_in_threadpool(execute_search)


@router.get("/{document_id}/chunks")
async def get_document_chunks(
    document_id: str,
    current_user: User = Depends(get_current_user),
):
    doc = await KnowledgeDocument.get(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu")
    if not doc.chunks_file_path:
        raise HTTPException(status_code=400, detail="Tài liệu chưa có file chunks")

    def read_chunks():
        client = get_minio()
        res = client.get_object(settings.MINIO_BUCKET, doc.chunks_file_path)
        try:
            lines = res.read().decode("utf-8").splitlines()
            return [json.loads(line) for line in lines if line.strip()]
        finally:
            res.close()
            res.release_conn()

    try:
        chunks = await run_in_threadpool(read_chunks)
        return chunks
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Không đọc được file chunks từ MinIO: {str(e)}",
        )


@router.get("/{document_id}/markdown", response_class=PlainTextResponse)
async def get_document_markdown(
    document_id: str,
    current_user: User = Depends(get_current_user),
):
    doc = await KnowledgeDocument.get(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu")
    if not doc.markdown_file_path:
        raise HTTPException(status_code=400, detail="Tài liệu chưa được chuyển đổi sang Markdown")

    def read_markdown() -> str:
        client = get_minio()
        res = client.get_object(settings.MINIO_BUCKET, doc.markdown_file_path)
        try:
            return res.read().decode("utf-8")
        finally:
            res.close()
            res.release_conn()

    try:
        content = await run_in_threadpool(read_markdown)
        return content
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Không đọc được nội dung Markdown từ MinIO: {str(e)}",
        )


@router.get("/{document_id}/images/{image_name}")
async def get_document_image(
    document_id: str,
    image_name: str,
):
    minio_path = f"documents/{document_id}/images/{image_name}"
    client = get_minio()

    def read_image():
        res = client.get_object(settings.MINIO_BUCKET, minio_path)
        try:
            return res.read()
        finally:
            res.close()
            res.release_conn()

    try:
        data = await run_in_threadpool(read_image)
        ext = image_name.split(".")[-1].lower() if "." in image_name else "png"
        content_type = f"image/{ext}" if ext in {"png", "jpeg", "jpg", "webp", "gif"} else "image/png"
        return Response(content=data, media_type=content_type)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy hình ảnh tài liệu: {str(e)}",
        )


@router.get("/{document_id}/view")
async def view_raw_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
):
    doc = await KnowledgeDocument.get(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu")

    def read_raw():
        client = get_minio()
        res = client.get_object(settings.MINIO_BUCKET, doc.raw_file_path)
        try:
            return res.read()
        finally:
            res.close()
            res.release_conn()

    try:
        content = await run_in_threadpool(read_raw)
        encoded_filename = urllib.parse.quote(doc.raw_file_name)
        return Response(
            content=content,
            media_type=doc.raw_content_type or "application/pdf",
            headers={
                "Content-Disposition": f"inline; filename*=UTF-8''{encoded_filename}",
            },
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Không đọc được tệp tin gốc từ MinIO: {str(e)}",
        )


@router.get("/{document_id}/download")
async def download_raw_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
):
    doc = await KnowledgeDocument.get(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu")

    def read_raw():
        client = get_minio()
        res = client.get_object(settings.MINIO_BUCKET, doc.raw_file_path)
        try:
            return res.read()
        finally:
            res.close()
            res.release_conn()

    try:
        content = await run_in_threadpool(read_raw)
        encoded_filename = urllib.parse.quote(doc.raw_file_name)
        return Response(
            content=content,
            media_type=doc.raw_content_type or "application/octet-stream",
            headers={
                "Content-Disposition": f"attachment; filename*=UTF-8''{encoded_filename}",
            },
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Không tải được tệp tin gốc từ MinIO: {str(e)}",
        )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(
    document_id: str,
    current_user: User = Depends(require_role(UserRole.TEACHER)),
):
    doc = await KnowledgeDocument.get(document_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Không tìm thấy tài liệu")

    def remove_objects():
        client = get_minio()
        bucket = settings.MINIO_BUCKET
        try:
            items = client.list_objects(bucket, prefix=f"documents/{document_id}/", recursive=True)
            for item in items:
                client.remove_object(bucket, item.object_name)
        except Exception:
            pass
        if doc.raw_file_path:
            try:
                client.remove_object(bucket, doc.raw_file_path)
            except Exception:
                pass
        if doc.markdown_file_path:
            try:
                client.remove_object(bucket, doc.markdown_file_path)
            except Exception:
                pass
        if doc.chunks_file_path:
            try:
                client.remove_object(bucket, doc.chunks_file_path)
            except Exception:
                pass

    await run_in_threadpool(remove_objects)
    await doc.delete()
    return None
