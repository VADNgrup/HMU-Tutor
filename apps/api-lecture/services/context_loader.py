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


async def get_frequent_wrong_questions(topic_code: str, limit: int = 5) -> List[Dict[str, Any]]:
    db = get_mongo_db()
    if db is None:
        return []
    try:
        pipeline = [
            {
                "$match": {
                    "status": "SUBMITTED",
                    "$or": [
                        {"test_snapshot.topic_code": topic_code},
                        {"items.selection_topic_code": topic_code},
                    ],
                }
            },
            {"$sort": {"submitted_at": -1}},
            {"$limit": 1000},
            {"$unwind": "$items"},
            {
                "$match": {
                    "$or": [
                        {"items.selection_topic_code": topic_code},
                        {"test_snapshot.topic_code": topic_code},
                    ],
                    "items.score": {"$in": [0, 0.0, None]},
                }
            },
            {
                "$group": {
                    "_id": "$items.question_id",
                    "wrong_count": {"$sum": 1},
                    "snapshot": {"$first": "$items.question_snapshot"},
                }
            },
            {"$sort": {"wrong_count": -1}},
            {"$limit": limit},
        ]
        results = await db["theory_test_sessions"].aggregate(pipeline).to_list(length=limit)
        
        wrong_questions = []
        for r in results:
            qid = r.get("_id")
            count = r.get("wrong_count", 0)
            snapshot = r.get("snapshot")
            if snapshot and isinstance(snapshot, dict) and snapshot.get("stem"):
                wrong_questions.append({
                    "question_id": str(qid),
                    "wrong_count": count,
                    "stem": snapshot.get("stem", ""),
                    "options": [
                        {"key": opt.get("key"), "text": opt.get("text")}
                        for opt in (snapshot.get("mcq_content", {}) or {}).get("options", [])
                    ],
                    "correct_key": (snapshot.get("mcq_content", {}) or {}).get("correct_key", ""),
                    "explanation": snapshot.get("explanation", ""),
                })
            elif qid:
                q_doc = await db["theory_questions"].find_one({"_id": qid})
                if q_doc and q_doc.get("content"):
                    c = q_doc.get("content", {})
                    wrong_questions.append({
                        "question_id": str(qid),
                        "wrong_count": count,
                        "stem": c.get("stem", ""),
                        "options": [
                            {"key": opt.get("key"), "text": opt.get("text")}
                            for opt in (c.get("mcq_content", {}) or {}).get("options", [])
                        ],
                        "correct_key": (c.get("mcq_content", {}) or {}).get("correct_key", ""),
                        "explanation": c.get("explanation", ""),
                    })

        return wrong_questions
    except Exception:
        return []


async def resolve_topic_context(
    topic_code: str,
    topic_name: str,
    weak_reason: Optional[str] = None,
) -> Tuple[str, str, List[str], List[Dict[str, Any]]]:
    source_refs: List[str] = []
    images: List[Dict[str, Any]] = []

    wrong_questions = await get_frequent_wrong_questions(topic_code, limit=4)

    docs_context = ""
    db = get_mongo_db()
    if db is not None:
        try:
            cursor = db["knowledge_documents"].find({"topic_codes": topic_code}).limit(3)
            doc_items = await cursor.to_list(length=3)
            doc_lines = []
            for d in doc_items:
                t = d.get("title")
                pub = d.get("publisher", "ĐH Y Hà Nội")
                cat = d.get("category", "TÀI LIỆU")
                if t:
                    source_refs.append(f"{cat}: {t} ({pub})")
                    doc_lines.append(f"- [{cat}] {t} (Nguồn: {pub})")
            if doc_lines:
                docs_context = "\nDANH MỤC TÀI LIỆU Y KHOA & GIÁO TRÌNH THAM CHIẾU:\n" + "\n".join(doc_lines)
        except Exception:
            pass

    wrong_q_context = ""
    if wrong_questions:
        lines = ["\nCÁC CÂU HỎI TRẮC NGHIỆM / TÌNH HUỐNG NHIỀU SINH VIÊN HAY LÀM SAI NHẤT TRONG CHỦ ĐỀ NÀY (HÃY ĐƯA VÀO PHÂN TÍCH TRONG BÀI GIẢNG):"]
        for i, wq in enumerate(wrong_questions, 1):
            stem = str(wq.get("stem") or "").strip()
            ans = str(wq.get("correct_key") or "")
            exp = str(wq.get("explanation") or "").strip()
            lines.append(f"Câu {i}: {stem}\n-> Đáp án đúng: {ans}. Giải thích nguyên nhân sai/bản chất: {exp}")
        wrong_q_context = "\n".join(lines)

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
                        full_context = md_text[:10000] + "\n" + wrong_q_context + "\n" + docs_context
                        return full_context, "WIKIPAGE", list(set(source_refs)), images
        except Exception:
            pass

    if db is not None:
        try:
            doc = await db["knowledge_documents"].find_one({"topic_codes": topic_code})
            if doc:
                md_path = doc.get("markdown_file_path")
                md_text = read_minio_text(md_path) if md_path else None
                if doc.get("title"):
                    source_refs.append(str(doc.get("title")))
                if md_text and md_text.strip():
                    full_context = md_text[:10000] + "\n" + wrong_q_context + "\n" + docs_context
                    return full_context, "DOCUMENT", list(set(source_refs)), images
        except Exception:
            pass

    fallback_ctx = f"Chủ đề y khoa: {topic_name} ({topic_code})."
    if weak_reason:
        fallback_ctx += f"\nTrọng tâm cần củng cố: {weak_reason}"
    fallback_ctx += "\n" + wrong_q_context + "\n" + docs_context
    return fallback_ctx, "TOPIC_PROFILE", list(set(source_refs)), images
