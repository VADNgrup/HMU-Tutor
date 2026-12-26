"""Orchestrator: PDF (MinIO) → wikipage + tuples + KG → MinIO + Neo4j."""
from __future__ import annotations

import json
import logging

from .config import Settings
from .kg_builder import KGBuilder
from .minio_client import MinIOClient
from .neo4j_writer import Neo4jWriter
from .models import (
    Node, Edge, Wikipage, ImageCaptionTuple, ProcessResult, KGPayload,
    NodeLabel, EdgeType,
)

log = logging.getLogger(__name__)


class KGPipeline:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.minio = MinIOClient(
            settings.minio_endpoint,
            settings.minio_access_key,
            settings.minio_secret_key,
            settings.minio_secure,
            settings.minio_bucket,
        )
        self.extractor = settings.make_pdf_extractor()
        self.llm = settings.make_llm()
        self.builder = KGBuilder(self.llm)
        self.neo4j = Neo4jWriter(
            settings.neo4j_uri, settings.neo4j_user, settings.neo4j_password,
            settings.neo4j_database,
        )

    # ------------------------------------------------------------------ #
    def process(
        self, minio_key: str, doc_meta: dict, pdf_bytes: bytes | None = None,
    ) -> ProcessResult:
        # 1) Fetch PDF (bỏ qua nếu đã có sẵn bytes, vd. CLI vừa upload)
        if pdf_bytes is None:
            log.info("Downloading %s from MinIO", minio_key)
            pdf_bytes = self.minio.get_object(minio_key)

        # 2) Extract
        doc = self.extractor.extract(pdf_bytes)
        log.info("Extracted %d chapters, %d images", len(doc.chapters), len(doc.images))

        # 3) Build KG
        kg, wikipages, tuples, image_assets = self.builder.build(
            doc, minio_key, doc_meta,
        )
        doc_id = kg.nodes[0].id

        # 4) Upload images + set Image.url
        self._upload_images(doc_id, image_assets, kg, tuples)

        # 5) Upload wikipages + create Wikipage node
        self._upload_wikipages(doc_id, wikipages, kg)

        # 6) Persist tuples JSON + văn bản gốc của chương (cho RAG)
        self._persist_tuples(doc_id, tuples)
        self._persist_chapter_texts(doc_id, doc)

        # 7) Import into Neo4j
        try:
            self.neo4j.ensure_constraints()
            self.neo4j.import_kg(kg)
        except Exception as exc:
            log.error("Neo4j import failed: %s", exc)
            raise RuntimeError(f"Neo4j import failed: {exc}") from exc

        # 8) Index RAG (chunk + embedding); lỗi ở đây không làm hỏng kết quả build
        if self.settings.rag_auto_index:
            try:
                rag = self.settings.make_rag(neo4j_driver=self.neo4j.driver, minio=self.minio, llm=self.llm)
                stats = rag.index(doc_id=doc_id)
                log.info("RAG index: %s", stats)
            except Exception as exc:
                log.warning("RAG index bị bỏ qua (%s). Chạy lại sau bằng: "
                            "python -m kg_builder.cli rag-index --doc-id %s", exc, doc_id)

        return ProcessResult(
            doc_id=doc_id,
            wikipages=wikipages,
            image_tuples=tuples,
            kg=kg.to_json(),
        )

    # ------------------------------------------------------------------ #
    def _upload_images(
        self, doc_id: str, image_assets: dict[str, tuple[bytes, str]],
        kg: KGPayload, tuples: list[ImageCaptionTuple],
    ) -> None:
        self.minio.ensure_bucket()
        for img_id, (data, ext) in image_assets.items():
            key = f"{self.settings.image_prefix}/{doc_id}/{img_id}.{ext}"
            try:
                self.minio.put_image(key, data, ext)
            except Exception as exc:
                log.warning("Upload image %s failed: %s", img_id, exc)
                continue
            url = self.minio.get_url(key)
            # Update Image node
            for n in kg.nodes:
                if n.id == img_id:
                    n.properties["url"] = url
                    break
            # Update tuple
            for t in tuples:
                if t.id == img_id:
                    t.minio_url = url
                    break

    def _upload_wikipages(
        self, doc_id: str, wikipages: list[Wikipage], kg: KGPayload,
    ) -> None:
        self.minio.ensure_bucket()
        for wp in wikipages:
            key = f"{self.settings.wiki_prefix}/{wp.id}.md"
            try:
                self.minio.put_text(key, wp.content_markdown)
                wp.minio_url = self.minio.get_url(key)
            except Exception as exc:
                log.warning("Upload wikipage %s failed: %s", wp.id, exc)

            kg.nodes.append(Node(
                id=wp.id,
                label=NodeLabel.WIKIPAGE.value,
                properties={
                    "topic_id": wp.topic_id,
                    "slug": wp.slug,
                    "title": wp.title,
                    "summary": wp.summary,
                    "minio_url": wp.minio_url,
                    "why_reason": wp.why_reason,
                    "prerequisites": wp.prerequisites,
                    "source_doc_id": wp.source_doc_id,
                    "page_range": wp.page_range,
                    "status": wp.status,
                },
            ))
            kg.edges.append(Edge(
                source=wp.topic_id, target=wp.id, type=EdgeType.HAS_WIKIPAGE.value,
                properties={"status": "draft"},
            ))

    def _persist_chapter_texts(self, doc_id: str, doc) -> None:
        from .kg_builder import make_id
        for idx, chapter in enumerate(doc.chapters):
            if not chapter.text.strip():
                continue
            key = f"{self.settings.chapter_prefix}/{doc_id}/{make_id('chap', doc_id, idx)}.txt"
            try:
                self.minio.put_text(key, chapter.text, content_type="text/plain; charset=utf-8")
            except Exception as exc:
                log.warning("Persist chapter text %s failed: %s", key, exc)

    def _persist_tuples(self, doc_id: str, tuples: list[ImageCaptionTuple]) -> None:
        key = f"{self.settings.tuple_prefix}/{doc_id}.json"
        payload = [t.model_dump() for t in tuples]
        try:
            self.minio.put_text(
                key, json.dumps(payload, ensure_ascii=False, indent=2),
                content_type="application/json; charset=utf-8",
            )
        except Exception as exc:
            log.warning("Persist tuples failed: %s", exc)