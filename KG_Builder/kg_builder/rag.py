"""RAG (GraphRAG) trên dữ liệu đã build.

Luồng:
  index:    Wikipage (markdown trên MinIO) + văn bản gốc của chương (nếu có)
            → chia chunk → embedding (Ollama) → node :Chunk trong Neo4j
            (Wikipage|Chapter)-[:HAS_CHUNK]->(Chunk), có vector index + fulltext index.
  retrieve: vector search + fulltext (BM25) trên Chunk, gộp bằng RRF,
            rồi mở rộng qua graph: MedicalConcept liên quan và quan hệ giữa chúng.
  answer:   LLM (Ollama) trả lời bằng tiếng Việt, chỉ dựa trên ngữ cảnh, trích nguồn [n].
"""
from __future__ import annotations

import hashlib
import logging
import re
from dataclasses import dataclass, field
from typing import Any

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from .llm_extractor import LLMError, normalize_ollama_url

log = logging.getLogger(__name__)
# Neo4j gửi nhiều thông báo INFO/WARNING (index đã tồn tại, nhãn chưa có...) làm rối log
logging.getLogger("neo4j.notifications").setLevel(logging.ERROR)

VECTOR_INDEX = "chunk_embedding"
CHUNK_FULLTEXT_INDEX = "chunk_text"
CONCEPT_FULLTEXT_INDEX = "concept_text"
CONCEPT_RELATIONS = ["HAS_SYMPTOM", "TREATED_BY", "DIAGNOSED_BY", "DIFFERENTIAL_OF", "CONTRAINDICATED_FOR"]


# ====================================================================== #
# Embedding
# ====================================================================== #
class Embedder:
    """Embedding qua Ollama (/api/embed) hoặc API tương thích OpenAI (/embeddings)."""

    def __init__(self, provider: str, base_url: str, model: str, api_key: str = "",
                 timeout: float = 600.0, batch_size: int = 16):
        self.provider = (provider or "ollama").lower().strip()
        self.model = model
        self.batch_size = batch_size
        if self.provider == "ollama":
            self.base_url = normalize_ollama_url(base_url)
            self.http = httpx.Client(base_url=self.base_url, timeout=timeout)
            self.client = None
        else:
            from openai import OpenAI
            self.base_url = base_url
            self.client = OpenAI(api_key=api_key or "none", base_url=base_url, timeout=timeout)
            self.http = None

    def check(self) -> None:
        if self.provider != "ollama":
            return
        try:
            r = self.http.get("/api/tags", timeout=10)
            r.raise_for_status()
        except httpx.HTTPError as exc:
            raise LLMError(
                f"Không kết nối được Ollama tại {self.base_url}. Hãy mở Ollama (hoặc chạy `ollama serve`)."
            ) from exc
        names = {m.get("name", "") for m in r.json().get("models", [])}
        wanted = self.model if ":" in self.model else f"{self.model}:latest"
        if self.model not in names and wanted not in names:
            raise LLMError(
                f"Ollama chưa có model embedding '{self.model}'. Chạy: ollama pull {self.model}"
            )

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=10), reraise=True)
    def _embed_batch(self, texts: list[str]) -> list[list[float]]:
        if self.provider == "ollama":
            r = self.http.post("/api/embed", json={"model": self.model, "input": texts, "truncate": True})
            r.raise_for_status()
            return r.json()["embeddings"]
        resp = self.client.embeddings.create(model=self.model, input=texts)
        return [d.embedding for d in resp.data]

    def embed(self, texts: list[str]) -> list[list[float]]:
        out: list[list[float]] = []
        for i in range(0, len(texts), self.batch_size):
            out.extend(self._embed_batch(texts[i:i + self.batch_size]))
        return out

    def embed_one(self, text: str) -> list[float]:
        return self.embed([text])[0]


# ====================================================================== #
# Chunking
# ====================================================================== #
@dataclass
class TextChunk:
    text: str
    heading: str = ""


_HEADING_RE = re.compile(r"^(#{1,6})\s+(.*)$")


def _split_long(text: str, size: int) -> list[str]:
    """Cắt đoạn quá dài theo câu, rồi theo ký tự."""
    if len(text) <= size:
        return [text]
    parts = re.split(r"(?<=[.!?;:])\s+", text)
    out, cur = [], ""
    for p in parts:
        while len(p) > size:
            if cur:
                out.append(cur)
                cur = ""
            out.append(p[:size])
            p = p[size:]
        if len(cur) + len(p) + 1 > size and cur:
            out.append(cur)
            cur = p
        else:
            cur = f"{cur} {p}".strip()
    if cur:
        out.append(cur)
    return out


def chunk_text(text: str, size: int = 1500, overlap: int = 200) -> list[TextChunk]:
    """Chia markdown/văn bản thành chunk, giữ tiêu đề mục làm ngữ cảnh.

    Mỗi mục (theo heading markdown) được gom đoạn văn tới `size` ký tự;
    chunk sau lặp lại `overlap` ký tự cuối của chunk trước trong cùng mục.
    """
    text = (text or "").replace("\r\n", "\n").strip()
    if not text:
        return []

    # 1) Tách theo heading
    sections: list[tuple[str, list[str]]] = []
    path: list[str] = []
    cur_lines: list[str] = []

    def flush():
        if any(l.strip() for l in cur_lines):
            sections.append((" > ".join(path), cur_lines.copy()))
        cur_lines.clear()

    for line in text.split("\n"):
        m = _HEADING_RE.match(line.strip())
        if m:
            flush()
            level, title = len(m.group(1)), m.group(2).strip()
            path[:] = path[: level - 1] + [title]
            continue
        cur_lines.append(line)
    flush()

    # 2) Cắt mỗi mục thành các mẩu <= size; giữ tên mục con ở đầu mẩu đầu tiên
    pieces: list[tuple[str, str]] = []  # (heading, text)
    for heading, lines in sections:
        paras = [p.strip() for p in re.split(r"\n\s*\n", "\n".join(lines)) if p.strip()]
        # Văn bản OCR thường không có dòng trống: coi mỗi dòng là một đoạn
        if len(paras) == 1 and len(paras[0]) > size:
            paras = [l.strip() for l in paras[0].split("\n") if l.strip()]
        leaf = heading.split(" > ")[-1] if heading else ""
        first = True
        for p in paras:
            for part in _split_long(p, size):
                if first and leaf:
                    part = f"{leaf}:\n{part}"
                    first = False
                pieces.append((heading, part))

    # 3) Gom các mẩu liền nhau (kể cả qua mục con) tới `size` ký tự, có overlap
    chunks: list[TextChunk] = []
    cur, cur_head = "", ""
    for heading, p in pieces:
        if cur and len(cur) + len(p) + 2 > size:
            chunks.append(TextChunk(cur, cur_head))
            tail = cur[-overlap:] if overlap > 0 else ""
            if tail and " " in tail:  # bắt đầu tail ở ranh giới từ
                tail = tail[tail.index(" ") + 1:]
            cur = f"{tail}\n{p}" if tail and len(tail) + len(p) + 1 <= size else p
            cur_head = heading
        else:
            if not cur:
                cur_head = heading
            cur = f"{cur}\n\n{p}" if cur else p
    if cur:
        chunks.append(TextChunk(cur, cur_head))
    return chunks


# ====================================================================== #
# Kết quả truy hồi
# ====================================================================== #
@dataclass
class RetrievedChunk:
    id: str
    text: str
    score: float
    heading: str = ""
    source_type: str = ""
    doc_id: str = ""
    doc_title: str = ""
    chapter_title: str = ""
    wikipage_id: str = ""
    wikipage_title: str = ""
    minio_url: str = ""
    page_start: int = 0
    page_end: int = 0
    vector_score: float | None = None
    fulltext_score: float | None = None

    def citation(self) -> str:
        title = self.wikipage_title or self.chapter_title or self.doc_id
        pages = f"tr. {self.page_start}" if self.page_start == self.page_end else f"tr. {self.page_start}-{self.page_end}"
        doc = self.doc_title or self.doc_id
        return f"{doc} — {title} ({pages})"

    def to_dict(self, max_text: int | None = 400) -> dict[str, Any]:
        return {
            "id": self.id,
            "score": round(self.score, 5),
            "vector_score": self.vector_score,
            "fulltext_score": self.fulltext_score,
            "source_type": self.source_type,
            "doc_id": self.doc_id,
            "doc_title": self.doc_title,
            "chapter_title": self.chapter_title,
            "wikipage_id": self.wikipage_id,
            "wikipage_title": self.wikipage_title,
            "heading": self.heading,
            "page_start": self.page_start,
            "page_end": self.page_end,
            "minio_url": self.minio_url,
            "citation": self.citation(),
            "text": self.text if max_text is None else self.text[:max_text],
        }


@dataclass
class GraphFact:
    source: str
    relation: str
    target: str
    evidence: str = ""
    page: int | None = None

    def render(self) -> str:
        s = f"({self.source}) -[{self.relation}]-> ({self.target})"
        if self.evidence:
            s += f' — "{self.evidence}"'
        return s

    def to_dict(self) -> dict[str, Any]:
        return {"source": self.source, "relation": self.relation, "target": self.target,
                "evidence": self.evidence, "page": self.page}


@dataclass
class RetrievalResult:
    question: str
    chunks: list[RetrievedChunk] = field(default_factory=list)
    concepts: list[dict[str, Any]] = field(default_factory=list)
    facts: list[GraphFact] = field(default_factory=list)


# ====================================================================== #
# Lucene helpers
# ====================================================================== #
_LUCENE_SPECIAL = re.compile(r'[+\-&|!(){}\[\]^"~*?:\\/]')
_STOPWORDS = {
    "là", "gì", "và", "của", "có", "các", "những", "cho", "trong", "với", "được", "khi", "nào",
    "như", "thế", "bao", "nhiêu", "không", "một", "này", "đó", "ra", "sao", "về", "the", "what",
    "how", "bị", "thì", "ở", "để", "hay", "hoặc", "nên", "cần", "làm",
}


def lucene_query(question: str) -> str:
    terms = [t for t in _LUCENE_SPECIAL.sub(" ", question.lower()).split() if t not in _STOPWORDS]
    return " OR ".join(terms[:32])


def _strip_think(text: str) -> str:
    return re.sub(r"<think>.*?</think>", "", text or "", flags=re.DOTALL).strip()


# ====================================================================== #
# Prompt
# ====================================================================== #
SYSTEM_PROMPT = """Bạn là trợ lý y khoa trả lời câu hỏi dựa trên tài liệu y khoa tiếng Việt.
Quy tắc:
- CHỈ dùng thông tin trong phần NGỮ CẢNH. Không bịa thêm liều thuốc, con số hay phác đồ.
- Sau mỗi ý, ghi nguồn bằng số đoạn trong ngoặc vuông, ví dụ [1] hoặc [2][3].
- Nếu ngữ cảnh không đủ để trả lời, nói rõ: "Tài liệu hiện có không đủ thông tin để trả lời câu hỏi này." và nêu phần nào có liên quan (nếu có).
- Trả lời bằng tiếng Việt, rõ ràng, có cấu trúc (gạch đầu dòng khi hợp lý).
- Văn bản ngữ cảnh có thể lấy từ OCR nên có lỗi chính tả; hãy hiểu theo nghĩa hợp lý nhất."""

USER_PROMPT = """NGỮ CẢNH
=== Các đoạn tài liệu ===
{chunks}

=== Quan hệ trong knowledge graph ===
{facts}

CÂU HỎI: {question}

Trả lời (có trích nguồn [n]):"""


# ====================================================================== #
# RAG service
# ====================================================================== #
class RAGService:
    def __init__(self, settings, neo4j_driver=None, minio=None, llm=None, embedder=None):
        self.s = settings
        if neo4j_driver is None:
            from neo4j import GraphDatabase
            neo4j_driver = GraphDatabase.driver(
                settings.neo4j_uri, auth=(settings.neo4j_user, settings.neo4j_password))
            self._own_driver = True
        else:
            self._own_driver = False
        self.driver = neo4j_driver
        self.database = settings.neo4j_database
        if minio is None:
            from .minio_client import MinIOClient
            minio = MinIOClient(settings.minio_endpoint, settings.minio_access_key,
                                settings.minio_secret_key, settings.minio_secure, settings.minio_bucket)
        self.minio = minio
        self._llm = llm
        self._embedder = embedder

    # ------------------------------------------------------------------ #
    @property
    def embedder(self) -> Embedder:
        if self._embedder is None:
            self._embedder = self.s.make_embedder()
        return self._embedder

    @property
    def llm(self):
        if self._llm is None:
            self._llm = self.s.make_llm()
            if self._llm is None:
                raise LLMError("LLM đang tắt (LLM_ENABLED=false) nên không sinh được câu trả lời.")
        return self._llm

    def close(self) -> None:
        if self._own_driver:
            self.driver.close()

    def _run(self, query: str, **params) -> list[dict]:
        with self.driver.session(database=self.database) as s:
            return s.run(query, **params).data()

    # ================================================================== #
    # Index
    # ================================================================== #
    def ensure_indexes(self, dimensions: int) -> None:
        with self.driver.session(database=self.database) as s:
            s.run("CREATE CONSTRAINT IF NOT EXISTS FOR (c:Chunk) REQUIRE c.id IS UNIQUE")
            existing = s.run(
                "SHOW INDEXES YIELD name, type, options WHERE name = $n RETURN options", n=VECTOR_INDEX
            ).data()
            if existing:
                cfg = (existing[0]["options"] or {}).get("indexConfig", {}) or {}
                dim = cfg.get("vector.dimensions")
                if dim and int(dim) != dimensions:
                    raise RuntimeError(
                        f"Vector index '{VECTOR_INDEX}' đang có {dim} chiều, model embedding hiện tại "
                        f"cho {dimensions} chiều. Chạy `rag-index --force --recreate-index` để tạo lại."
                    )
            s.run(
                f"CREATE VECTOR INDEX {VECTOR_INDEX} IF NOT EXISTS FOR (c:Chunk) ON c.embedding "
                "OPTIONS {indexConfig: {`vector.dimensions`: $dim, `vector.similarity_function`: 'cosine'}}",
                dim=dimensions,
            )
            s.run(f"CREATE FULLTEXT INDEX {CHUNK_FULLTEXT_INDEX} IF NOT EXISTS "
                  "FOR (c:Chunk) ON EACH [c.text, c.heading]")
            s.run(f"CREATE FULLTEXT INDEX {CONCEPT_FULLTEXT_INDEX} IF NOT EXISTS "
                  "FOR (m:MedicalConcept) ON EACH [m.name, m.description]")
            s.run("CALL db.awaitIndexes(300)")

    def drop_vector_index(self) -> None:
        self._run(f"DROP INDEX {VECTOR_INDEX} IF EXISTS")

    def _sources(self, doc_id: str | None) -> list[dict]:
        """Các nguồn văn bản cần index: Wikipage và Chapter (văn bản gốc)."""
        return self._run(
            """
            MATCH (d:Document)-[:HAS_CHAPTER]->(ch:Chapter)-[:CONTAINS]->(t:Topic)
            WHERE $doc_id IS NULL OR d.id = $doc_id
            OPTIONAL MATCH (t)-[:HAS_WIKIPAGE]->(w:Wikipage)
            RETURN d.id AS doc_id, d.title AS doc_title,
                   ch.id AS chapter_id, ch.title AS chapter_title,
                   ch.page_start AS page_start, ch.page_end AS page_end,
                   t.id AS topic_id, w.id AS wikipage_id, w.title AS wikipage_title,
                   w.summary AS wikipage_summary, w.minio_url AS minio_url
            ORDER BY d.id, ch.page_start
            """,
            doc_id=doc_id,
        )

    def _load_text(self, key: str) -> str | None:
        from minio.error import S3Error
        try:
            return self.minio.get_object(key).decode("utf-8", errors="replace")
        except S3Error as exc:
            if exc.code in ("NoSuchKey", "NoSuchObject"):
                return None
            raise

    def index(self, doc_id: str | None = None, force: bool = False,
              recreate_index: bool = False) -> dict[str, Any]:
        """Tạo/cập nhật Chunk + embedding. Bỏ qua nguồn chưa đổi (theo hash) trừ khi force."""
        self.embedder.check()
        sources = self._sources(doc_id)
        if not sources:
            return {"sources": 0, "indexed": 0, "skipped": 0, "chunks": 0,
                    "message": "Không có Chapter/Wikipage nào trong Neo4j" + (f" cho doc_id={doc_id}" if doc_id else "")}

        if recreate_index:
            self.drop_vector_index()
        dim = len(self.embedder.embed_one("kiểm tra"))
        self.ensure_indexes(dim)

        stats = {"sources": 0, "indexed": 0, "skipped": 0, "missing": 0, "chunks": 0,
                 "embed_model": self.embedder.model, "dimensions": dim}
        for row in sources:
            items: list[tuple[str, str, str, str]] = []  # (source_label, source_id, source_type, text)
            if row["wikipage_id"]:
                md = self._load_text(f"{self.s.wiki_prefix}/{row['wikipage_id']}.md")
                if md is None:
                    md = row.get("wikipage_summary") or ""
                items.append(("Wikipage", row["wikipage_id"], "wikipage", md))
            if self.s.rag_index_chapters:
                raw = self._load_text(f"{self.s.chapter_prefix}/{row['doc_id']}/{row['chapter_id']}.txt")
                if raw:
                    items.append(("Chapter", row["chapter_id"], "chapter", raw))

            for label, source_id, source_type, text in items:
                stats["sources"] += 1
                if not text.strip():
                    stats["missing"] += 1
                    continue
                n = self._index_source(row, label, source_id, source_type, text, force)
                if n is None:
                    stats["skipped"] += 1
                else:
                    stats["indexed"] += 1
                    stats["chunks"] += n
                    log.info("Indexed %s %s: %d chunks", label, source_id, n)
        return stats

    def _index_source(self, row: dict, label: str, source_id: str, source_type: str,
                      text: str, force: bool) -> int | None:
        src_hash = hashlib.sha1(
            f"{self.embedder.model}|{self.s.rag_chunk_chars}|{self.s.rag_chunk_overlap}|{text}".encode("utf-8")
        ).hexdigest()
        if not force:
            existing = self._run(
                f"MATCH (:{label} {{id: $sid}})-[:HAS_CHUNK]->(c:Chunk) RETURN c.source_hash AS h LIMIT 1",
                sid=source_id,
            )
            if existing and existing[0]["h"] == src_hash:
                return None

        chunks = chunk_text(text, self.s.rag_chunk_chars, self.s.rag_chunk_overlap)
        title = row.get("wikipage_title") or row.get("chapter_title") or ""
        # Đưa tiêu đề vào văn bản embedding để chunk ngắn vẫn mang đủ ngữ cảnh
        embed_inputs = [f"{title}\n{c.heading}\n{c.text}".strip() for c in chunks]
        vectors = self.embedder.embed(embed_inputs) if chunks else []

        rows = []
        for i, (c, vec) in enumerate(zip(chunks, vectors)):
            rows.append({
                "id": "chunk_" + hashlib.md5(f"{source_id}|{i}".encode()).hexdigest()[:12],
                "text": c.text, "heading": c.heading, "chunk_index": i, "embedding": vec,
            })

        meta = {
            "source_id": source_id, "source_type": source_type, "source_hash": src_hash,
            "embed_model": self.embedder.model,
            "doc_id": row["doc_id"], "doc_title": row.get("doc_title") or "",
            "chapter_id": row["chapter_id"], "chapter_title": row.get("chapter_title") or "",
            "topic_id": row["topic_id"],
            "wikipage_id": row.get("wikipage_id") or "", "wikipage_title": row.get("wikipage_title") or "",
            "minio_url": row.get("minio_url") or "",
            "page_start": int(row.get("page_start") or 0), "page_end": int(row.get("page_end") or 0),
        }

        def tx_fn(tx):
            # Chỉ xoá Chunk do chính RAG tạo cho nguồn này (dữ liệu dẫn xuất, tạo lại được)
            tx.run(f"MATCH (:{label} {{id: $sid}})-[:HAS_CHUNK]->(c:Chunk) DETACH DELETE c", sid=source_id)
            tx.run(
                f"""
                MATCH (src:{label} {{id: $sid}})
                UNWIND $rows AS r
                MERGE (c:Chunk {{id: r.id}})
                SET c += $meta, c.text = r.text, c.heading = r.heading, c.chunk_index = r.chunk_index
                WITH src, c, r
                CALL db.create.setNodeVectorProperty(c, 'embedding', r.embedding)
                MERGE (src)-[:HAS_CHUNK]->(c)
                """,
                sid=source_id, rows=rows, meta=meta,
            )

        with self.driver.session(database=self.database) as s:
            s.execute_write(tx_fn)
        return len(rows)

    def delete_index(self, doc_id: str | None = None) -> int:
        """Xoá Chunk (dữ liệu dẫn xuất của RAG). Không đụng tới node gốc."""
        rec = self._run(
            "MATCH (c:Chunk) WHERE $doc_id IS NULL OR c.doc_id = $doc_id "
            "WITH c, c.id AS id DETACH DELETE c RETURN count(id) AS n",
            doc_id=doc_id,
        )
        return rec[0]["n"] if rec else 0

    def stats(self) -> dict[str, Any]:
        rows = self._run(
            "MATCH (c:Chunk) RETURN c.doc_id AS doc_id, c.source_type AS source_type, "
            "count(*) AS chunks, collect(DISTINCT c.embed_model) AS models ORDER BY doc_id"
        )
        idx = self._run("SHOW INDEXES YIELD name, type, state, options "
                        "WHERE name IN $names RETURN name, type, state, options",
                        names=[VECTOR_INDEX, CHUNK_FULLTEXT_INDEX, CONCEPT_FULLTEXT_INDEX])
        return {"chunks": rows, "indexes": idx}

    # ================================================================== #
    # Retrieve
    # ================================================================== #
    def retrieve(self, question: str, top_k: int | None = None, doc_id: str | None = None,
                 use_graph: bool = True) -> RetrievalResult:
        top_k = top_k or self.s.rag_top_k
        cand = max(top_k * 4, 20)
        result = RetrievalResult(question=question)

        vec = self.embedder.embed_one(question)
        vec_rows = self._run(
            f"""
            CALL db.index.vector.queryNodes('{VECTOR_INDEX}', $k, $vec) YIELD node, score
            WHERE $doc_id IS NULL OR node.doc_id = $doc_id
            RETURN node.id AS id, score
            """,
            k=cand * (3 if doc_id else 1), vec=vec, doc_id=doc_id,
        )[:cand]

        ft_rows: list[dict] = []
        lq = lucene_query(question)
        if lq:
            try:
                ft_rows = self._run(
                    f"""
                    CALL db.index.fulltext.queryNodes('{CHUNK_FULLTEXT_INDEX}', $q, {{limit: $k}})
                    YIELD node, score
                    WHERE $doc_id IS NULL OR node.doc_id = $doc_id
                    RETURN node.id AS id, score
                    """,
                    q=lq, k=cand, doc_id=doc_id,
                )
            except Exception as exc:  # truy vấn Lucene lỗi không nên làm hỏng cả câu hỏi
                log.warning("Fulltext search failed: %s", exc)

        # Reciprocal Rank Fusion
        K = 60
        fused: dict[str, dict[str, Any]] = {}
        for rank, r in enumerate(vec_rows):
            f = fused.setdefault(r["id"], {"score": 0.0})
            f["score"] += 1.0 / (K + rank + 1)
            f["vector_score"] = round(r["score"], 5)
        for rank, r in enumerate(ft_rows):
            f = fused.setdefault(r["id"], {"score": 0.0})
            f["score"] += 1.0 / (K + rank + 1)
            f["fulltext_score"] = round(r["score"], 5)

        best = sorted(fused.items(), key=lambda kv: kv[1]["score"], reverse=True)[:top_k]
        if not best:
            return result

        rows = self._run(
            "MATCH (c:Chunk) WHERE c.id IN $ids RETURN c {.*, embedding: null} AS c",
            ids=[cid for cid, _ in best],
        )
        details = {r["c"]["id"]: r["c"] for r in rows}
        for cid, f in best:
            c = details.get(cid)
            if not c:
                continue
            result.chunks.append(RetrievedChunk(
                id=cid, text=c.get("text", ""), score=f["score"], heading=c.get("heading", ""),
                source_type=c.get("source_type", ""), doc_id=c.get("doc_id", ""),
                doc_title=c.get("doc_title", ""), chapter_title=c.get("chapter_title", ""),
                wikipage_id=c.get("wikipage_id", ""), wikipage_title=c.get("wikipage_title", ""),
                minio_url=c.get("minio_url", ""), page_start=c.get("page_start", 0) or 0,
                page_end=c.get("page_end", 0) or 0,
                vector_score=f.get("vector_score"), fulltext_score=f.get("fulltext_score"),
            ))

        if use_graph:
            self._expand_graph(result, lq)
        return result

    def _expand_graph(self, result: RetrievalResult, lq: str) -> None:
        """Tìm MedicalConcept liên quan tới câu hỏi và quan hệ 1 bước giữa chúng."""
        chunk_ids = [c.id for c in result.chunks]
        q_lower = result.question.lower()
        concept_scores: dict[str, float] = {}

        # (a) concept khớp fulltext với câu hỏi
        if lq:
            try:
                hits = self._run(
                    f"CALL db.index.fulltext.queryNodes('{CONCEPT_FULLTEXT_INDEX}', $q, {{limit: 15}}) "
                    "YIELD node, score RETURN node.id AS id, score", q=lq,
                )
                top = max((h["score"] for h in hits), default=0) or 1.0
                for h in hits:  # chuẩn hoá về 0..3 để so được với điểm khớp tên bên dưới
                    concept_scores[h["id"]] = 3.0 * h["score"] / top
            except Exception as exc:
                log.warning("Concept fulltext search failed: %s", exc)

        # (b) concept được các topic của chunk truy hồi nhắc tới, và tên xuất hiện trong câu hỏi/chunk
        context_text = q_lower + "\n" + "\n".join(c.text.lower() for c in result.chunks)
        for r in self._run(
            """
            MATCH (c:Chunk) WHERE c.id IN $ids
            MATCH (t:Topic {id: c.topic_id})-[:MENTIONS]->(m:MedicalConcept)
            RETURN DISTINCT m.id AS id, toLower(m.name) AS name
            """, ids=chunk_ids,
        ):
            name = r["name"] or ""
            if len(name) >= 3 and name in q_lower:
                concept_scores[r["id"]] = concept_scores.get(r["id"], 0) + 5.0
            elif len(name) >= 3 and name in context_text:
                concept_scores[r["id"]] = concept_scores.get(r["id"], 0) + 1.0

        top_ids = [cid for cid, _ in sorted(concept_scores.items(), key=lambda kv: kv[1], reverse=True)[:10]]
        if not top_ids:
            return
        result.concepts = self._run(
            "MATCH (m:MedicalConcept) WHERE m.id IN $ids "
            "RETURN m.id AS id, m.name AS name, m.category AS category, m.description AS description",
            ids=top_ids,
        )
        rels = self._run(
            """
            MATCH (a:MedicalConcept)-[r]->(b:MedicalConcept)
            WHERE (a.id IN $ids OR b.id IN $ids) AND type(r) IN $types
            RETURN a.id AS a_id, b.id AS b_id, a.name AS source, type(r) AS relation, b.name AS target,
                   r.evidence AS evidence, r.page AS page
            LIMIT 500
            """,
            ids=top_ids, types=CONCEPT_RELATIONS,
        )
        # Quan hệ của concept liên quan nhất lên trước
        rels.sort(key=lambda r: concept_scores.get(r["a_id"], 0) + concept_scores.get(r["b_id"], 0),
                  reverse=True)
        seen = set()
        for r in rels[: self.s.rag_max_facts * 2]:
            if len(result.facts) >= self.s.rag_max_facts:
                break
            key = (r["source"], r["relation"], r["target"])
            if key in seen:
                continue
            seen.add(key)
            result.facts.append(GraphFact(r["source"], r["relation"], r["target"],
                                          r.get("evidence") or "", r.get("page")))

    # ================================================================== #
    # Answer
    # ================================================================== #
    def build_prompt(self, ret: RetrievalResult) -> str:
        budget = self.s.rag_max_context_chars
        parts = []
        for i, c in enumerate(ret.chunks, 1):
            head = f"[{i}] Nguồn: {c.citation()}" + (f" | Mục: {c.heading}" if c.heading else "")
            block = f"{head}\n{c.text}"
            if budget - len(block) < 0 and parts:
                break
            budget -= len(block)
            parts.append(block)
        facts = "\n".join(f"- {f.render()}" for f in ret.facts) or "(không có)"
        return USER_PROMPT.format(chunks="\n\n".join(parts) or "(không tìm thấy đoạn nào)",
                                  facts=facts, question=ret.question)

    def ask(self, question: str, top_k: int | None = None, doc_id: str | None = None,
            use_graph: bool = True) -> dict[str, Any]:
        question = (question or "").strip()
        if not question:
            raise ValueError("Câu hỏi rỗng")
        ret = self.retrieve(question, top_k=top_k, doc_id=doc_id, use_graph=use_graph)
        if not ret.chunks:
            return {"question": question, "answer": "Chưa có dữ liệu nào được index cho RAG "
                    "(hãy chạy `rag-index`), hoặc không tìm thấy đoạn tài liệu liên quan.",
                    "sources": [], "graph_facts": [], "concepts": []}

        answer = _strip_think(self.llm.chat(
            [{"role": "system", "content": SYSTEM_PROMPT},
             {"role": "user", "content": self.build_prompt(ret)}],
            temperature=self.s.rag_temperature,
        ))
        cited = {int(n) for n in re.findall(r"\[(\d+)\]", answer)}
        sources = []
        for i, c in enumerate(ret.chunks, 1):
            d = c.to_dict()
            d["ref"] = i
            d["cited"] = i in cited
            sources.append(d)
        return {
            "question": question,
            "answer": answer,
            "sources": sources,
            "graph_facts": [f.to_dict() for f in ret.facts],
            "concepts": ret.concepts,
        }
