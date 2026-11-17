import asyncio
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException, Query
from neo4j import GraphDatabase
from core.config import settings

router = APIRouter(prefix="/api/v1/kg", tags=["Knowledge Graph Management"])

_neo4j_driver = None

def get_neo4j_driver():
    global _neo4j_driver
    if _neo4j_driver is None:
        _neo4j_driver = GraphDatabase.driver(
            settings.NEO4J_URI,
            auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD)
        )
    return _neo4j_driver

class UpdateNodeRequest(BaseModel):
    name: str = Field(..., description="Tên node chính trong Neo4j")
    new_name: Optional[str] = Field(None, description="Tên mới nếu muốn đổi tên")
    display_name: Optional[str] = None
    aliases: Optional[List[str]] = Field(default_factory=list, description="Tên gọi khác / Đồng nghĩa")
    type: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    report_reason: Optional[str] = None

class CreateTripletRequest(BaseModel):
    source_name: str
    relation: str
    target_name: str
    source_type: Optional[str] = "CƠ_QUAN"
    target_type: Optional[str] = "CƠ_QUAN"
    evidence: Optional[str] = ""

class ReportNodeRequest(BaseModel):
    name: str
    reason: str

@router.get("/stats")
async def get_kg_stats():
    driver = get_neo4j_driver()
    def _run(tx):
        node_count = tx.run("MATCH (n:AnatomyEntity) RETURN count(n)").single()[0]
        rel_count = tx.run("MATCH ()-[r]->() RETURN count(r)").single()[0]
        reported_res = tx.run("""
        MATCH (n:AnatomyEntity)
        WHERE n.status = 'REPORTED' OR n.report_reason IS NOT NULL
        RETURN n.name as name, n.type as type, n.report_reason as report_reason, n.status as status, n.source_page as source_page
        """)
        reported_nodes = []
        for r in reported_res:
            reported_nodes.append({
                "id": r["name"],
                "label": r["name"],
                "type": r["type"] or "CƠ_QUAN",
                "report_reason": r["report_reason"] or "Cần xác minh",
                "status": r["status"] or "REPORTED",
                "source_page": r["source_page"]
            })
        return {
            "total_nodes": node_count,
            "total_triplets": rel_count,
            "reported_nodes": len(reported_nodes),
            "reported_items": reported_nodes
        }
    loop = asyncio.get_event_loop()
    with driver.session() as session:
        data = await loop.run_in_executor(None, session.execute_read, _run)
    return data

@router.get("/graph")
async def get_kg_graph(
    search: Optional[str] = Query(None),
    entity_type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    center: Optional[str] = Query(None),
    limit: int = Query(25, ge=1, le=100)
):
    driver = get_neo4j_driver()

    def _run(tx):
        nodes_map = {}
        edges = []

        if center and center.strip():
            center_name = center.strip()
            query = """
            MATCH (a:AnatomyEntity)
            WHERE toLower(a.name) = toLower($center)
            OPTIONAL MATCH (a)-[r]-(b:AnatomyEntity)
            RETURN a, r, b
            LIMIT $limit
            """
            res = tx.run(query, {"center": center_name, "limit": limit})
        else:
            conditions = []
            params = {"limit": limit}

            if search and search.strip():
                conditions.append(
                    "(toLower(a.name) CONTAINS toLower($search) OR any(alias IN coalesce(a.aliases, []) WHERE toLower(alias) CONTAINS toLower($search)))"
                )
                params["search"] = search.strip()

            if entity_type and entity_type != "ALL":
                conditions.append("a.type = $entity_type")
                params["entity_type"] = entity_type

            if status == "REPORTED":
                conditions.append("(a.status = 'REPORTED' OR a.report_reason IS NOT NULL)")
            elif status == "ACTIVE":
                conditions.append("(a.status IS NULL OR a.status = 'ACTIVE')")

            where_clause = ""
            if conditions:
                where_clause = "WHERE " + " AND ".join(conditions)

            query = f"""
            MATCH (a:AnatomyEntity)
            {where_clause}
            WITH a LIMIT $limit
            OPTIONAL MATCH (a)-[r]->(b:AnatomyEntity)
            RETURN a, r, b
            """
            res = tx.run(query, params)

        for record in res:
            a_node = record["a"]
            if a_node:
                a_props = dict(a_node)
                a_id = a_props.get("name", str(a_node.element_id))
                if a_id not in nodes_map:
                    nodes_map[a_id] = {
                        "id": a_id,
                        "label": a_props.get("name", a_id),
                        "type": a_props.get("type", "CƠ_QUAN"),
                        "aliases": a_props.get("aliases", []),
                        "status": a_props.get("status", "ACTIVE"),
                        "report_reason": a_props.get("report_reason"),
                        "description": a_props.get("description", ""),
                        "source_page": a_props.get("source_page"),
                        "degree": 0
                    }

            b_node = record["b"]
            r_rel = record["r"]

            if b_node and r_rel:
                b_props = dict(b_node)
                b_id = b_props.get("name", str(b_node.element_id))
                if b_id not in nodes_map:
                    nodes_map[b_id] = {
                        "id": b_id,
                        "label": b_props.get("name", b_id),
                        "type": b_props.get("type", "CƠ_QUAN"),
                        "aliases": b_props.get("aliases", []),
                        "status": b_props.get("status", "ACTIVE"),
                        "report_reason": b_props.get("report_reason"),
                        "description": b_props.get("description", ""),
                        "source_page": b_props.get("source_page"),
                        "degree": 0
                    }

                nodes_map[a_id]["degree"] += 1
                nodes_map[b_id]["degree"] += 1

                edges.append({
                    "id": f"{a_id}-{r_rel.type}-{b_id}",
                    "source": a_id,
                    "target": b_id,
                    "relation": r_rel.type,
                    "evidence": dict(r_rel).get("evidence", "")
                })

        return {
            "nodes": list(nodes_map.values()),
            "edges": edges,
            "count_nodes": len(nodes_map),
            "count_edges": len(edges)
        }

    loop = asyncio.get_event_loop()
    with driver.session() as session:
        data = await loop.run_in_executor(None, session.execute_read, _run)
    return data

@router.post("/nodes/update")
async def update_kg_node(req: UpdateNodeRequest):
    driver = get_neo4j_driver()

    def _run(tx):
        target_name = req.name
        if req.new_name and req.new_name.strip() and req.new_name.strip() != req.name:
            target_name = req.new_name.strip()
            rename_query = """
            MATCH (n:AnatomyEntity {name: $name})
            SET n.name = $new_name
            """
            tx.run(rename_query, {"name": req.name, "new_name": target_name})

        query = """
        MATCH (n:AnatomyEntity {name: $target_name})
        SET n.aliases = $aliases,
            n.updated_at = datetime()
        """
        params = {
            "target_name": target_name,
            "aliases": req.aliases or []
        }
        if req.type:
            query += ", n.type = $type"
            params["type"] = req.type
        if req.description is not None:
            query += ", n.description = $description"
            params["description"] = req.description
        if req.status is not None:
            query += ", n.status = $status"
            params["status"] = req.status
            if req.status == "ACTIVE":
                query += ", n.report_reason = NULL"
        tx.run(query, params)
        return {"success": True, "message": f"Đã cập nhật node {target_name}", "new_name": target_name}

    loop = asyncio.get_event_loop()
    with driver.session() as session:
        result = await loop.run_in_executor(None, session.execute_write, _run)
    return result

@router.delete("/nodes/{name}")
async def delete_kg_node(name: str):
    driver = get_neo4j_driver()

    def _run(tx):
        query = """
        MATCH (n:AnatomyEntity {name: $name})
        DETACH DELETE n
        RETURN count(n) as deleted_count
        """
        res = tx.run(query, {"name": name}).single()
        deleted = res["deleted_count"] if res else 0
        if deleted == 0:
            raise HTTPException(status_code=404, detail="Không tìm thấy node cần xóa")
        return {"success": True, "message": f"Đã xóa node {name} và toàn bộ liên kết"}

    loop = asyncio.get_event_loop()
    with driver.session() as session:
        result = await loop.run_in_executor(None, session.execute_write, _run)
    return result

@router.post("/nodes/report")
async def report_kg_node(req: ReportNodeRequest):
    driver = get_neo4j_driver()

    def _run(tx):
        query = """
        MATCH (n:AnatomyEntity {name: $name})
        SET n.status = 'REPORTED',
            n.report_reason = $reason,
            n.reported_at = datetime()
        RETURN n.name
        """
        res = tx.run(query, {"name": req.name, "reason": req.reason}).single()
        if not res:
            raise HTTPException(status_code=404, detail="Không tìm thấy node cần báo cáo")
        return {"success": True, "message": f"Đã ghi nhận báo cáo cho node {req.name}"}

    loop = asyncio.get_event_loop()
    with driver.session() as session:
        result = await loop.run_in_executor(None, session.execute_write, _run)
    return result

@router.post("/triplets/create")
async def create_kg_triplet(req: CreateTripletRequest):
    driver = get_neo4j_driver()

    rel_name = req.relation.strip().replace(" ", "_").upper()
    if not rel_name:
        raise HTTPException(status_code=400, detail="Tên quan hệ không hợp lệ")

    def _run(tx):
        query = f"""
        MERGE (a:AnatomyEntity {{name: $source_name}})
        ON CREATE SET a.type = $source_type, a.status = 'ACTIVE', a.aliases = []
        MERGE (b:AnatomyEntity {{name: $target_name}})
        ON CREATE SET b.type = $target_type, b.status = 'ACTIVE', b.aliases = []
        MERGE (a)-[r:{rel_name}]->(b)
        SET r.evidence = $evidence, r.created_at = datetime()
        RETURN a.name, b.name
        """
        tx.run(query, {
            "source_name": req.source_name.strip(),
            "target_name": req.target_name.strip(),
            "source_type": req.source_type or "CƠ_QUAN",
            "target_type": req.target_type or "CƠ_QUAN",
            "evidence": req.evidence or ""
        })
        return {"success": True, "message": f"Đã tạo quan hệ {req.source_name} -[{rel_name}]-> {req.target_name}"}

    loop = asyncio.get_event_loop()
    with driver.session() as session:
        result = await loop.run_in_executor(None, session.execute_write, _run)
    return result
