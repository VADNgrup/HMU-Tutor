from __future__ import annotations
import logging
from neo4j import GraphDatabase

from .models import KGPayload, NodeLabel, EdgeType

log = logging.getLogger(__name__)

ALLOWED_LABELS = {l.value for l in NodeLabel}
ALLOWED_EDGES = {e.value for e in EdgeType} | {"RELATED_TO", "HAS_WIKIPAGE"}


def _safe_label(label: str) -> str:
    return label if label in ALLOWED_LABELS else NodeLabel.MEDICAL_CONCEPT.value


def _safe_edge(edge_type: str) -> str:
    return edge_type if edge_type in ALLOWED_EDGES else "RELATED_TO"


def _sanitize_props(props: dict) -> dict:
    out = {}
    for k, v in props.items():
        if v is None:
            continue
        if isinstance(v, (str, int, float, bool)):
            out[k] = v
        elif isinstance(v, (list, tuple)):
            if all(isinstance(x, (str, int, float, bool)) for x in v):
                out[k] = list(v)
            else:
                out[k] = [str(x) for x in v]
        else:
            out[k] = str(v)
    return out


class Neo4jWriter:
    def __init__(self, uri: str, user: str, password: str, database: str = "neo4j"):
        self.driver = GraphDatabase.driver(uri, auth=(user, password))
        self.database = database

    def close(self) -> None:
        self.driver.close()

    # ------------------------------------------------------------------ #
    def ensure_constraints(self) -> None:
        with self.driver.session(database=self.database) as s:
            for label in ALLOWED_LABELS:
                s.run(
                    f"CREATE CONSTRAINT IF NOT EXISTS "
                    f"FOR (n:{label}) REQUIRE n.id IS UNIQUE"
                )

    def document_exists(self, doc_id: str) -> bool:
        """True nếu Document này đã được import (KG ghi trong một transaction)."""
        with self.driver.session(database=self.database) as s:
            rec = s.run(
                f"MATCH (d:{NodeLabel.DOCUMENT.value} {{id: $id}}) RETURN count(d) AS c",
                id=doc_id,
            ).single()
            return bool(rec and rec["c"])

    def import_kg(self, kg: KGPayload) -> None:
        with self.driver.session(database=self.database) as s:
            s.execute_write(self._import_tx, kg)

    def _import_tx(self, tx, kg: KGPayload) -> None:
        for n in kg.nodes:
            label = _safe_label(n.label)
            tx.run(
                f"MERGE (n:{label} {{id: $id}}) SET n += $props",
                id=n.id, props=_sanitize_props(n.properties),
            )
        for e in kg.edges:
            edge_type = _safe_edge(e.type)
            tx.run(
                f"MATCH (a {{id: $s}}) MATCH (b {{id: $t}}) "
                f"MERGE (a)-[r:{edge_type}]->(b) SET r += $props",
                s=e.source, t=e.target, props=_sanitize_props(e.properties),
            )

    def export_json(self, kg: KGPayload) -> dict:
        return kg.to_json()
    