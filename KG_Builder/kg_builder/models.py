from __future__ import annotations
from enum import Enum
from typing import Any
from pydantic import BaseModel, Field


class NodeLabel(str, Enum):
    DOCUMENT = "Document"
    CHAPTER = "Chapter"
    TOPIC = "Topic"
    IMAGE = "Image"
    MEDICAL_CONCEPT = "MedicalConcept"
    WIKIPAGE = "Wikipage"
    COMPETENCY = "Competency"
    CHUNK = "Chunk"


class EdgeType(str, Enum):
    CONTAINS = "CONTAINS"
    HAS_CHAPTER = "HAS_CHAPTER"
    HAS_WIKIPAGE = "HAS_WIKIPAGE"
    MENTIONS = "MENTIONS"
    HAS_IMAGE = "HAS_IMAGE"
    ILLUSTRATED_BY = "ILLUSTRATED_BY"
    HAS_SYMPTOM = "HAS_SYMPTOM"
    TREATED_BY = "TREATED_BY"
    DIAGNOSED_BY = "DIAGNOSED_BY"
    DIFFERENTIAL_OF = "DIFFERENTIAL_OF"
    CONTRAINDICATED_FOR = "CONTRAINDICATED_FOR"
    MAPS_TO = "MAPS_TO"
    HAS_CHUNK = "HAS_CHUNK"


class Node(BaseModel):
    id: str
    label: str
    properties: dict[str, Any] = Field(default_factory=dict)


class Edge(BaseModel):
    source: str
    target: str
    type: str
    properties: dict[str, Any] = Field(default_factory=dict)


class KGPayload(BaseModel):
    nodes: list[Node] = Field(default_factory=list)
    edges: list[Edge] = Field(default_factory=list)

    def to_json(self) -> dict:
        return {
            "nodes": [
                {"id": n.id, "label": n.label, "properties": n.properties}
                for n in self.nodes
            ],
            "edges": [
                {"source": e.source, "target": e.target,
                 "type": e.type, "properties": e.properties}
                for e in self.edges
            ],
        }


class ImageCaptionTuple(BaseModel):
    id: str
    page: int
    minio_url: str = ""
    caption: str = ""
    description: str = ""


class Wikipage(BaseModel):
    id: str
    topic_id: str
    slug: str
    title: str
    summary: str
    content_markdown: str
    minio_url: str = ""
    why_reason: str = ""
    prerequisites: list[str] = Field(default_factory=list)
    source_doc_id: str
    page_range: list[int]
    status: str = "draft"


class ProcessResult(BaseModel):
    doc_id: str
    wikipages: list[Wikipage]
    image_tuples: list[ImageCaptionTuple]
    kg: dict