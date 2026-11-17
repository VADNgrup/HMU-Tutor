const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface KGNode {
  id: string;
  label: string;
  type: string;
  aliases?: string[];
  status?: string;
  report_reason?: string | null;
  description?: string;
  source_page?: number;
  degree?: number;
}

export interface KGEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  evidence?: string;
}

export interface KGGraphResponse {
  nodes: KGNode[];
  edges: KGEdge[];
  count_nodes: number;
  count_edges: number;
}

export interface KGStatsResponse {
  total_nodes: number;
  total_triplets: number;
  reported_nodes: number;
  reported_items?: KGNode[];
}

export async function fetchKGStats(): Promise<KGStatsResponse> {
  const res = await fetch(`${API_URL}/api/v1/kg/stats`, { cache: "no-store" });
  if (!res.ok) throw new Error("Không thể tải thống kê Neo4j");
  return res.json();
}

export async function fetchKGGraph(params?: {
  search?: string;
  entity_type?: string;
  status?: string;
  center?: string;
  limit?: number;
}): Promise<KGGraphResponse> {
  const searchParams = new URLSearchParams();
  if (params?.search) searchParams.set("search", params.search);
  if (params?.entity_type && params.entity_type !== "ALL") searchParams.set("entity_type", params.entity_type);
  if (params?.status && params.status !== "ALL") searchParams.set("status", params.status);
  if (params?.center) searchParams.set("center", params.center);
  searchParams.set("limit", String(params?.limit || 25));

  const res = await fetch(`${API_URL}/api/v1/kg/graph?${searchParams.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Không thể tải dữ liệu đồ thị Neo4j");
  return res.json();
}

export async function updateKGNode(payload: {
  name: string;
  new_name?: string;
  display_name?: string;
  aliases?: string[];
  type?: string;
  description?: string;
  status?: string;
}) {
  const res = await fetch(`${API_URL}/api/v1/kg/nodes/update`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Cập nhật node thất bại");
  return res.json();
}

export async function deleteKGNode(name: string) {
  const res = await fetch(`${API_URL}/api/v1/kg/nodes/${encodeURIComponent(name)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Xóa node thất bại");
  return res.json();
}

export async function reportKGNode(payload: { name: string; reason: string }) {
  const res = await fetch(`${API_URL}/api/v1/kg/nodes/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Báo cáo node thất bại");
  return res.json();
}

export async function createKGTriplet(payload: {
  source_name: string;
  relation: string;
  target_name: string;
  source_type?: string;
  target_type?: string;
  evidence?: string;
}) {
  const res = await fetch(`${API_URL}/api/v1/kg/triplets/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Tạo bộ ba quan hệ thất bại");
  return res.json();
}
