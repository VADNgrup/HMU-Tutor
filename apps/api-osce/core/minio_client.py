from datetime import timedelta
from typing import BinaryIO, Iterator
from urllib.parse import urlsplit

from minio import Minio
from minio.datatypes import Bucket, Object
from minio.error import S3Error
from minio.helpers import ObjectWriteResult

from pydantic import BaseModel
MB = 1024 ** 2


class UploadPart(BaseModel):
    part_number: str
    upload_id: str

class MinioClient:
    def __init__(
        self,
        endpoint: str,
        access_key: str,
        secret_key: str,
        *,
        bucket_name: str | None = None,
        secure: bool = False,
        public_url: str | None = None,
        region: str = "us-east-1",
    ):

        self._endpoint = endpoint
        self._access_key = access_key
        self._secret_key = secret_key
        self._bucket_name = bucket_name
        self._client = Minio(
            self._endpoint,
            access_key=self._access_key,
            secret_key=self._secret_key,
            secure=secure,
        )
        self._public_client = self._client
        if public_url:
            public = urlsplit(public_url)
            if public.scheme not in {"http", "https"} or not public.netloc or public.path not in {"", "/"} or public.query or public.fragment:
                raise ValueError("MINIO_PUBLIC_URL must be an http(s) origin without a path")
            self._public_client = Minio(
                public.netloc,
                access_key=self._access_key,
                secret_key=self._secret_key,
                secure=public.scheme == "https",
                region=region,
            )

    @property
    def client(self) -> Minio:
        return self._client

    @property
    def bucket_name(self) -> str:
        if self._bucket_name is None:
            raise AttributeError("Bucket name is not set.")
        return self._bucket_name

    def bucket_exists(self, bucket_name: str) -> bool:
        return self.client.bucket_exists(bucket_name)

    def file_exists(self, filename: str, *, bucket_name: str | None = None, nullable: bool = True) -> bool:
        bucket_name = bucket_name or self.bucket_name

        try:
            self.client.stat_object(bucket_name=bucket_name, object_name=filename)
            return True
        except S3Error:
            if not nullable:
                raise
            return False

    def stat_file(self, filename: str, *, bucket_name: str | None = None, nullable: bool = True):
        bucket_name = bucket_name or self.bucket_name
        try:
            return self.client.stat_object(bucket_name=bucket_name, object_name=filename)
        except S3Error:
            if not nullable:
                raise
            return None

    def presigned_get_url(
        self,
        filename: str,
        *,
        bucket_name: str | None = None,
        nullable: bool = True,
        expires: timedelta = timedelta(days=7),
        response_headers: dict | None = None,
    ) -> str:
        bucket_name = bucket_name or self.bucket_name
        if not nullable:
            self.file_exists(filename, bucket_name=bucket_name, nullable=False)
        return self._public_client.presigned_get_object(
            bucket_name=bucket_name,
            object_name=filename,
            expires=expires,
            response_headers=response_headers,
        )

    def create_multipart_upload(
        self,
        filename: str,
        *,
        bucket_name: str | None = None,
        headers: dict | None = None,
    ) -> str:
        bucket_name = bucket_name or self.bucket_name
        headers = headers or {}
        return self.client._create_multipart_upload(bucket_name=bucket_name, object_name=filename, headers=headers)

    def complete_multipart_upload(
        self,
        filename: str,
        upload_id: str,
        max_parts: int,
        *,
        bucket_name: str | None = None,
    ) -> None:
        bucket_name = bucket_name or self.bucket_name
        part_list = self.client._list_parts(
            bucket_name=bucket_name,
            object_name=filename,
            upload_id=upload_id,
            max_parts=max_parts,
        )
        self.client._complete_multipart_upload(
            bucket_name=bucket_name,
            object_name=filename,
            upload_id=upload_id,
            parts=part_list.parts,
        )

    def presigned_put_url(
        self,
        filename: str,
        *,
        bucket_name: str | None = None,
        upload_part: UploadPart | dict[str, str] | None = None,
        expires: timedelta = timedelta(days=2),
    ) -> str:
        bucket_name = bucket_name or self.bucket_name
        upload_part_map = {}
        if upload_part is not None:
            if isinstance(upload_part, dict):
                upload_part = UploadPart.model_validate(upload_part)

            if int(upload_part.part_number) < 1:
                raise AttributeError(f"Invalid part number: {upload_part.part_number}")

            upload_part_map = upload_part.model_dump()

        return self._public_client.get_presigned_url(
            "PUT",
            bucket_name,
            filename,
            expires=expires,
            extra_query_params=upload_part_map,
        )

    def upload(
        self,
        filename: str,
        data: BinaryIO,
        *,
        length: int = -1,
        content_type: str = "application/octet-stream",
        num_parallel_uploads: int = 3,
        bucket_name: str | None = None,
    ) -> ObjectWriteResult:
        bucket_name = bucket_name or self.bucket_name

        return self.client.put_object(
            bucket_name=bucket_name,
            object_name=filename,
            data=data,
            length=length,
            content_type=content_type,
            part_size=64 * MB,
            num_parallel_uploads=num_parallel_uploads,
        )

    def download(self, filename: str, *, bucket_name: str | None = None) -> bytes:
        bucket_name = bucket_name or self.bucket_name
        response = self.client.get_object(bucket_name=bucket_name, object_name=filename)
        try:
            return response.read()
        finally:
            response.close()
            response.release_conn()

    def get_buckets_list(self) -> list[Bucket]:
        return self.client.list_buckets()

    def get_objects_list(
        self,
        *,
        bucket_name: str | None = None,
        prefix: str | None = None,
        recursive: bool = False,
    ) -> Iterator[Object]:
        bucket_name = bucket_name or self.bucket_name
        return self.client.list_objects(bucket_name=bucket_name, prefix=prefix, recursive=recursive)

    def delete_object(self, filename: str, *, bucket_name: str | None = None) -> None:
        bucket_name = bucket_name or self.bucket_name
        self.client.remove_object(bucket_name=bucket_name, object_name=filename)

    def delete_prefix(self, prefix: str, *, bucket_name: str | None = None) -> int:
        bucket_name = bucket_name or self.bucket_name
        normalized = prefix.lstrip("/")
        if not normalized:
            return 0
        objects = list(self.get_objects_list(bucket_name=bucket_name, prefix=normalized, recursive=True))
        deleted = 0
        for obj in objects:
            self.client.remove_object(bucket_name=bucket_name, object_name=obj.object_name)
            deleted += 1
        return deleted
