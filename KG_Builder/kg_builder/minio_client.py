from __future__ import annotations
from io import BytesIO

from minio import Minio


class MinIOClient:
    def __init__(
        self, endpoint: str, access_key: str, secret_key: str,
        secure: bool, bucket: str,
    ):
        self.client = Minio(
            endpoint, access_key=access_key, secret_key=secret_key, secure=secure,
        )
        self.bucket = bucket

    def ensure_bucket(self) -> None:
        if not self.client.bucket_exists(self.bucket):
            self.client.make_bucket(self.bucket)

    def get_object(self, key: str) -> bytes:
        resp = self.client.get_object(self.bucket, key)
        try:
            return resp.read()
        finally:
            resp.close()
            resp.release_conn()

    def put_object(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> None:
        self.client.put_object(
            self.bucket, key, BytesIO(data), length=len(data), content_type=content_type,
        )

    def put_text(self, key: str, text: str, content_type: str = "text/markdown; charset=utf-8") -> None:
        self.put_object(key, text.encode("utf-8"), content_type)

    def put_image(self, key: str, data: bytes, ext: str = "png") -> None:
        ctype = {
            "png": "image/png",
            "jpg": "image/jpeg",
            "jpeg": "image/jpeg",
            "gif": "image/gif",
            "webp": "image/webp",
        }.get(ext.lower(), "application/octet-stream")
        self.put_object(key, data, ctype)

    def get_url(self, key: str) -> str:
        scheme = "https" if self.client._base_url.is_https else "http"
        # BaseURL.host đã gồm cổng (vd "localhost:9000"); minio 7.2 không có .port
        host = self.client._base_url.host
        return f"{scheme}://{host}/{self.bucket}/{key}"