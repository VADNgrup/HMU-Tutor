from typing import Any, Dict, List, Optional, Tuple
from neo4j import GraphDatabase
from minio import Minio
from core.config import settings
from core.database import get_mongo_db

_neo4j_driver = None
_minio_client = None


def get_neo4j():
    global _neo4j_driver
    if _neo4j_driver is None and settings.NEO4J_URI:
        _neo4j_driver = GraphDatabase.driver(
            settings.NEO4J_URI,
            auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD),
        )
    return _neo4j_driver


def get_minio():
    global _minio_client
    if _minio_client is None and settings.MINIO_ENDPOINT:
        endpoint = settings.MINIO_ENDPOINT.replace("http://", "").replace("https://", "")
        secure = settings.MINIO_ENDPOINT.startswith("https://")
        _minio_client = Minio(
            endpoint,
            access_key=settings.MINIO_ROOT_USER,
            secret_key=settings.MINIO_ROOT_PASSWORD,
            secure=secure,
        )
    return _minio_client


def read_minio_text(path: str) -> Optional[str]:
    if not path:
        return None
    client = get_minio()
    if client is None or not settings.MINIO_BUCKET:
        return None
    try:
        obj = client.get_object(settings.MINIO_BUCKET, path)
        data = obj.read().decode("utf-8", errors="ignore")
        obj.close()
        obj.release_conn()
        return data
    except Exception:
        return None


async def resolve_topic_context(
    topic_code: str,
    topic_name: str,
    weak_reason: Optional[str] = None,
) -> Tuple[str, str, List[str], List[Dict[str, Any]]]:
    source_refs: List[str] = []
    images: List[Dict[str, Any]] = []

    driver = get_neo4j()
    if driver is not None:
        try:
            with driver.session() as session:
                rec = session.run(
                    """
                    MATCH (t:Topic {id: $topic_code})-[:HAS_WIKIPAGE]->(w:Wikipage)
                    OPTIONAL MATCH (w)-[:CITES]->(d:Document)
                    OPTIONAL MATCH (w)-[:EMBEDS]->(img:Image)
                    RETURN w.title AS title, w.summary AS summary,
                           w.why_reason AS why_reason, w.minio_url AS minio_url,
                           w.content_markdown AS content_markdown,
                           d.title AS doc_title,
                           collect(DISTINCT {url: img.url, caption: img.caption}) AS images
                    """,
                    topic_code=topic_code,
                ).single()
                if rec:
                    md_text = read_minio_text(rec.get("minio_url") or "") or rec.get("content_markdown") or ""
                    if rec.get("doc_title"):
                        source_refs.append(str(rec.get("doc_title")))
                    if rec.get("title"):
                        source_refs.append(f"Wikipage: {rec.get('title')}")
                    for img in rec.get("images") or []:
                        if img and img.get("url"):
                            images.append(img)
                    if md_text.strip():
                        return md_text[:12000], "WIKIPAGE", source_refs, images
        except Exception:
            pass

    db = get_mongo_db()
    if db is not None:
        try:
            doc = await db["knowledge_documents"].find_one({"topic_codes": topic_code})
            if doc:
                md_path = doc.get("markdown_file_path")
                md_text = read_minio_text(md_path) if md_path else None
                if doc.get("title"):
                    source_refs.append(str(doc.get("title")))
                if md_text and md_text.strip():
                    return md_text[:12000], "DOCUMENT", source_refs, images
        except Exception:
            pass

    fallback_ctx = f"Chủ đề y khoa: {topic_name} ({topic_code})."
    if weak_reason:
        fallback_ctx += f"\nTrọng tâm cần củng cố: {weak_reason}"
    return fallback_ctx, "TOPIC_PROFILE", source_refs, images
