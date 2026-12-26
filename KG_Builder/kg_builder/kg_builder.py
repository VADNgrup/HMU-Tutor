"""Ghép các node/edge theo topology đã đề xuất."""
from __future__ import annotations

import hashlib
import logging
from slugify import slugify

from .models import (
    Node, Edge, KGPayload, ImageCaptionTuple, Wikipage, NodeLabel, EdgeType,
)
from .pdf_extractor import ExtractedDocument, ExtractedChapter, ExtractedImage
from .llm_extractor import LLMExtractor

log = logging.getLogger(__name__)


def make_id(prefix: str, *parts: object) -> str:
    key = "|".join(str(p) for p in parts)
    h = hashlib.md5(key.encode("utf-8")).hexdigest()[:10]
    return f"{prefix}_{h}"


RELATION_TYPES = {
    "HAS_SYMPTOM", "TREATED_BY", "DIAGNOSED_BY",
    "DIFFERENTIAL_OF", "CONTRAINDICATED_FOR",
}


class KGBuilder:
    def __init__(self, llm: LLMExtractor | None = None):
        self.llm = llm

    def build(
        self,
        doc: ExtractedDocument,
        source_path: str,
        doc_meta: dict,
    ) -> tuple[KGPayload, list[Wikipage], list[ImageCaptionTuple], dict[str, tuple[bytes, str]]]:
        doc_id = doc_meta.get("id") or make_id(
            "doc", source_path, doc.metadata.get("title", "")
        )
        kg = KGPayload()

        # -------- Document node --------
        kg.nodes.append(Node(
            id=doc_id,
            label=NodeLabel.DOCUMENT.value,
            properties={
                "title": doc_meta.get("title") or doc.metadata.get("title", "Untitled"),
                "specialty": doc_meta.get("specialty", ""),
                "year": int(doc_meta.get("year") or 0),
                "source": source_path,
            },
        ))

        wikipages: list[Wikipage] = []
        tuples: list[ImageCaptionTuple] = []
        image_assets: dict[str, tuple[bytes, str]] = {}

        concept_index: dict[str, Node] = {}  # name.lower() -> node

        for idx, chapter in enumerate(doc.chapters):
            self._process_chapter(
                chapter, idx, doc_id, source_path,
                kg, wikipages, tuples, image_assets, concept_index,
            )

        return kg, wikipages, tuples, image_assets

    # ------------------------------------------------------------------ #
    def _process_chapter(
        self, chapter: ExtractedChapter, idx: int, doc_id: str, source_path: str,
        kg: KGPayload, wikipages: list[Wikipage],
        tuples: list[ImageCaptionTuple],
        image_assets: dict[str, tuple[bytes, str]],
        concept_index: dict[str, Node],
    ) -> None:
        chapter_id = make_id("chap", doc_id, idx)
        topic_id = make_id("topic", doc_id, idx)

        # Chapter node
        kg.nodes.append(Node(
            id=chapter_id,
            label=NodeLabel.CHAPTER.value,
            properties={
                "title": chapter.title,
                "section": chapter.section,
                "summary": "",
                "page_start": chapter.page_start,
                "page_end": chapter.page_end,
            },
        ))
        kg.edges.append(Edge(
            source=doc_id, target=chapter_id, type=EdgeType.HAS_CHAPTER.value,
            properties={"source_doc_id": doc_id, "status": "pending"},
        ))

        # Topic node
        kg.nodes.append(Node(
            id=topic_id,
            label=NodeLabel.TOPIC.value,
            properties={
                "title": chapter.title,
                "summary": "",
            },
        ))
        kg.edges.append(Edge(
            source=chapter_id, target=topic_id, type=EdgeType.CONTAINS.value,
            properties={"source_doc_id": doc_id, "status": "pending"},
        ))
        # Document -CONTAINS-> Topic (theo spec)
        kg.edges.append(Edge(
            source=doc_id, target=topic_id, type=EdgeType.CONTAINS.value,
            properties={"source_doc_id": doc_id, "status": "pending"},
        ))

        # -------- Images --------
        chapter_image_nodes: list[tuple[Node, ExtractedImage]] = []
        for img in chapter.images:
            img_id = make_id("img", doc_id, img.page, img.index)
            node = Node(
                id=img_id,
                label=NodeLabel.IMAGE.value,
                properties={
                    "url": "",  # updated after upload
                    "caption": img.caption,
                    "description": "",
                    "source": source_path,
                    "page": img.page,
                },
            )
            kg.nodes.append(node)
            kg.edges.append(Edge(
                source=topic_id, target=img_id, type=EdgeType.HAS_IMAGE.value,
                properties={
                    "source_doc_id": doc_id, "page": img.page,
                    "status": "pending",
                },
            ))
            tuples.append(ImageCaptionTuple(
                id=img_id, page=img.page, caption=img.caption,
            ))
            image_assets[img_id] = (img.data, img.ext)
            chapter_image_nodes.append((node, img))

        # -------- LLM extraction --------
        extracted = {"concepts": [], "relations": []}
        if self.llm and chapter.text.strip():
            extracted = self.llm.extract_concepts(
                chapter.text, doc_id, chapter.title,
                chapter.page_start, chapter.page_end,
            )

        # Add concepts + MENTIONS edges
        mentioned: set[str] = set()
        for c in extracted.get("concepts", []):
            name = (c.get("name") or "").strip()
            if not name:
                continue
            key = name.lower()
            if key in mentioned:
                continue
            mentioned.add(key)
            node = concept_index.get(key)
            if node is None:
                node = self._make_concept_node(name, c)
                kg.nodes.append(node)
                concept_index[key] = node
            # Mỗi topic nhắc tới concept đều có cạnh MENTIONS, kể cả concept đã có từ chương trước
            kg.edges.append(Edge(
                source=topic_id, target=node.id, type=EdgeType.MENTIONS.value,
                properties={
                    "source_doc_id": doc_id,
                    "page": chapter.page_start,
                    "status": "pending",
                },
            ))

        # Add inter-concept relations
        for rel in extracted.get("relations", []):
            src_name = (rel.get("source_name") or "").strip().lower()
            tgt_name = (rel.get("target_name") or "").strip().lower()
            rtype = (rel.get("type") or "").upper()
            if rtype not in RELATION_TYPES:
                continue
            src = concept_index.get(src_name)
            tgt = concept_index.get(tgt_name)
            if not src or not tgt:
                continue
            kg.edges.append(Edge(
                source=src.id, target=tgt.id, type=rtype,
                properties={
                    "source_doc_id": doc_id,
                    "page": chapter.page_start,
                    "evidence": rel.get("evidence", ""),
                    "status": "pending",
                },
            ))

        # -------- Wikipage --------
        wp_data: dict = {}
        if self.llm and chapter.text.strip():
            wp_data = self.llm.build_wikipage(
                chapter.text, chapter.title, doc_id,
                chapter.page_start, chapter.page_end,
            ) or {}

        wiki_id = f"wiki_{topic_id}"

        def _str(key: str) -> str:
            v = wp_data.get(key)
            return v.strip() if isinstance(v, str) else ""

        prereq = wp_data.get("prerequisites") or []
        if isinstance(prereq, str):
            prereq = [prereq]
        prereq = [str(x) for x in prereq if x] if isinstance(prereq, list) else []

        slug = _str("slug") or slugify(chapter.title) or wiki_id
        content_md = _str("content_markdown") or self._fallback_markdown(chapter)
        summary = _str("summary")

        wp = Wikipage(
            id=wiki_id,
            topic_id=topic_id,
            slug=slug,
            title=_str("title") or chapter.title,
            summary=summary,
            content_markdown=content_md,
            why_reason=_str("why_reason"),
            prerequisites=prereq,
            source_doc_id=doc_id,
            page_range=[chapter.page_start, chapter.page_end],
            status="draft",
        )
        wikipages.append(wp)

        # Update Topic summary
        for n in kg.nodes:
            if n.id == topic_id:
                n.properties["summary"] = summary or content_md[:200]
                break

    # ------------------------------------------------------------------ #
    @staticmethod
    def _make_concept_node(name: str, c: dict) -> Node:
        return Node(
            id=make_id("mc", name.lower()),
            label=NodeLabel.MEDICAL_CONCEPT.value,
            properties={
                "name": name,
                "category": c.get("category", "other"),
                "aliases": c.get("aliases", []) or [],
                "description": c.get("description", "") or "",
                "code": c.get("code", "") or "",
                "status": "pending",
            },
        )

    @staticmethod
    def _fallback_markdown(chapter: ExtractedChapter) -> str:
        header = f"# {chapter.title}\n\n"
        body = chapter.text.strip()[:8000]
        return header + body + "\n"