from functools import lru_cache
from io import BytesIO
from uuid import UUID, uuid4
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from minio import Minio
from minio.error import S3Error
from starlette.concurrency import run_in_threadpool
from urllib3 import PoolManager, Timeout
from urllib3.exceptions import HTTPError

from core.config import settings
from core.dependencies import get_current_user, require_role
from models import UserRole


router = APIRouter(prefix="/api/v1/images", tags=["Images"])
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MAX_IMAGE_SIZE = 10 * 1024 * 1024


@lru_cache
def get_minio() -> Minio:
    endpoint = urlsplit(settings.MINIO_ENDPOINT)
    if endpoint.scheme not in {"http", "https"} or not endpoint.netloc or not settings.MINIO_BUCKET:
        raise HTTPException(503, "MinIO is not configured")
    return Minio(
        endpoint.netloc, 
        access_key=settings.MINIO_ROOT_USER,
        secret_key=settings.MINIO_ROOT_PASSWORD, 
        secure=endpoint.scheme == "https",
        http_client=PoolManager(timeout=Timeout(connect=5, read=15), retries=False)
    )


@router.post("", status_code=201, dependencies=[Depends(require_role(UserRole.SYSTEM_ADMIN))])
async def upload_image(file: UploadFile = File(...)):
    if file.content_type not in IMAGE_TYPES:
        raise HTTPException(415, "Supported images: JPEG, PNG, WebP, GIF")
    data = await file.read(MAX_IMAGE_SIZE + 1)
    if not data or len(data) > MAX_IMAGE_SIZE:
        raise HTTPException(413, "Image must be non-empty and at most 10 MiB")
    image_id = uuid4().hex

    def store():
        client = get_minio()
        if not client.bucket_exists(settings.MINIO_BUCKET):
            client.make_bucket(settings.MINIO_BUCKET)
        client.put_object(settings.MINIO_BUCKET, image_id, BytesIO(data), len(data), content_type=file.content_type)

    try:
        await run_in_threadpool(store)
    except (S3Error, OSError, HTTPError) as error:
        raise HTTPException(502, "Image storage unavailable") from error
    return {"image_url": f"/api/v1/images/{image_id}"}


@router.get("/{image_id}", dependencies=[Depends(get_current_user)])
def get_image(image_id: UUID):
    try:
        response = get_minio().get_object(settings.MINIO_BUCKET, image_id.hex)
        try:
            return Response(response.read(), media_type=response.headers.get("Content-Type", "application/octet-stream"))
        finally:
            response.close()
            response.release_conn()
    except S3Error as error:
        status = 404 if error.code in {"NoSuchKey", "NoSuchBucket", "NoSuchObject"} else 502
        raise HTTPException(status, "Image not found" if status == 404 else "Image storage unavailable") from error
    except (OSError, HTTPError) as error:
        raise HTTPException(502, "Image storage unavailable") from error
