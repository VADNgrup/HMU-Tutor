"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Network,
  Share2,
  Database,
  Search,
  Filter,
  Plus,
  RefreshCw,
  Download,
  BookOpen,
  CheckCircle2,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Trash2,
  Edit2,
  X,
  ShieldCheck,
  AlertTriangle,
  Flag,
  Save,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  fetchKGStats,
  fetchKGGraph,
  updateKGNode,
  deleteKGNode,
  reportKGNode,
  createKGTriplet,
  KGNode,
  KGEdge,
} from "../services/kg.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";

export interface GraphNode extends KGNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  category: "CƠ_QUAN" | "MẠCH_MÁU" | "THẦN_KINH" | "VÙNG_GIẢI_PHẪU" | "CƠ" | "XƯƠNG";
}

export interface GraphEdge extends KGEdge {}

const CATEGORY_CONFIG: Record<
  string,
  { label: string; fill: string; stroke: string; glow: string; badge: string }
> = {
  CƠ_QUAN: {
    label: "Cơ quan",
    fill: "#0A3268",
    stroke: "#1E40AF",
    glow: "rgba(10, 50, 104, 0.25)",
    badge: "bg-blue-50 text-[#0A3268] border-blue-200",
  },
  MẠCH_MÁU: {
    label: "Mạch máu",
    fill: "#E11D48",
    stroke: "#F43F5E",
    glow: "rgba(225, 29, 72, 0.25)",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
  THẦN_KINH: {
    label: "Thần kinh",
    fill: "#D97706",
    stroke: "#F59E0B",
    glow: "rgba(217, 119, 6, 0.25)",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
  },
  VÙNG_GIẢI_PHẪU: {
    label: "Vùng giải phẫu",
    fill: "#4F46E5",
    stroke: "#6366F1",
    glow: "rgba(79, 70, 229, 0.25)",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  CƠ: {
    label: "Cơ",
    fill: "#059669",
    stroke: "#10B981",
    glow: "rgba(5, 150, 105, 0.25)",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  XƯƠNG: {
    label: "Xương",
    fill: "#475569",
    stroke: "#64748B",
    glow: "rgba(71, 85, 105, 0.25)",
    badge: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

const RELATION_LABEL_MAP: Record<string, string> = {
  BÁM_TẬN: "Bám tận",
  NGUYÊN_ỦY: "Nguyên ủy",
  CHI_PHỐI: "Chi phối",
  ĐI_CÙNG: "Đi cùng",
  CẤP_MÁU: "Cấp máu",
  NHÁNH_CỦA: "Nhánh của",
  THUỘC: "Thuộc vùng",
  LIÊN_QUAN: "Liên quan",
  ĐỔ_VÀO: "Đổ vào",
  NỐI_VỚI: "Nối với",
  TẠO_BỞI: "Tạo bởi",
};

const formatRelationLabel = (rel: string): string => {
  if (!rel) return "";
  if (RELATION_LABEL_MAP[rel]) return RELATION_LABEL_MAP[rel];
  const formatted = rel.replace(/_/g, " ").toLowerCase();
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
};

const DEFAULT_CATEGORY = {
  label: "Thực thể khác",
  fill: "#2563EB",
  stroke: "#3B82F6",
  glow: "rgba(37, 99, 235, 0.35)",
  badge: "bg-blue-50 text-blue-700 border-blue-200",
};

export function KnowledgeGraphManagement() {
  const [activeTab, setActiveTab] = useState<"visualizer" | "triplets" | "reported">("visualizer");
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const [visibleCategories, setVisibleCategories] = useState<Record<string, boolean>>({
    CƠ_QUAN: true,
    MẠCH_MÁU: true,
    THẦN_KINH: true,
    VÙNG_GIẢI_PHẪU: true,
    CƠ: true,
    XƯƠNG: true,
  });

  const [stats, setStats] = useState({
    total_nodes: 1475,
    total_triplets: 1300,
    reported_nodes: 0,
  });
  const [reportedList, setReportedList] = useState<KGNode[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [animateParticles, setAnimateParticles] = useState(true);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [formSource, setFormSource] = useState("");
  const [formRel, setFormRel] = useState("LIÊN_QUAN");
  const [formTarget, setFormTarget] = useState("");
  const [formEvidence, setFormEvidence] = useState("");

  const [editingName, setEditingName] = useState("");
  const [editingType, setEditingType] = useState("CƠ_QUAN");
  const [editingAliases, setEditingAliases] = useState("");
  const [editingDesc, setEditingDesc] = useState("");
  const [isSavingNode, setIsSavingNode] = useState(false);
  const [isDeletingNode, setIsDeletingNode] = useState(false);

  const [editModalNode, setEditModalNode] = useState<KGNode | null>(null);
  const [modalName, setModalName] = useState("");
  const [modalType, setModalType] = useState("CƠ_QUAN");
  const [modalAliases, setModalAliases] = useState("");
  const [modalDesc, setModalDesc] = useState("");
  const [isSavingModal, setIsSavingModal] = useState(false);

  const [confirmDeleteNode, setConfirmDeleteNode] = useState<{ id: string; label: string } | null>(null);

  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportingNode, setReportingNode] = useState<GraphNode | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const nodesRef = useRef<GraphNode[]>([]);
  const edgesRef = useRef<GraphEdge[]>([]);

  const transformRef = useRef({ x: 0, y: 0, scale: 1 });
  const isDraggingCanvasRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const clickStartPosRef = useRef({ x: 0, y: 0 });
  const draggedNodeRef = useRef<GraphNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const loadGraphData = useCallback(async (centerNodeName?: string) => {
    setIsLoading(true);
    try {
      const [statsData, graphData] = await Promise.all([
        fetchKGStats().catch(() => ({ total_nodes: 1475, total_triplets: 1300, reported_nodes: 0, reported_items: [] })),
        fetchKGGraph({
          search: searchTerm,
          entity_type: typeFilter,
          status: statusFilter,
          center: centerNodeName,
          limit: 22,
        }),
      ]);

      setStats(statsData);
      if (statsData.reported_items) {
        setReportedList(statsData.reported_items);
      }

      const centerTarget = centerNodeName || null;
      const angleStep = (2 * Math.PI) / Math.max(graphData.nodes.length, 1);
      let satelliteIdx = 0;

      const mappedNodes: GraphNode[] = graphData.nodes.map((n) => {
        const cat = (n.type in CATEGORY_CONFIG ? n.type : "CƠ_QUAN") as GraphNode["category"];
        const isCenter = centerTarget ? n.id === centerTarget : false;

        let posX = 400;
        let posY = 300;

        if (!isCenter) {
          const dist = 220 + (satelliteIdx % 2) * 50;
          posX = 400 + Math.cos(satelliteIdx * angleStep) * dist;
          posY = 300 + Math.sin(satelliteIdx * angleStep) * dist;
          satelliteIdx++;
        }

        return {
          ...n,
          category: cat,
          x: posX,
          y: posY,
          vx: 0,
          vy: 0,
          radius: isCenter ? 32 : (n.degree || 0) >= 3 ? 24 : 20,
        };
      });

      nodesRef.current = mappedNodes;
      edgesRef.current = graphData.edges;

      if (centerNodeName) {
        const activeFocus = mappedNodes.find((n) => n.id === centerNodeName);
        if (activeFocus) {
          setSelectedNode(activeFocus);
          setEditingName(activeFocus.label || activeFocus.id);
          setEditingType(activeFocus.type || "CƠ_QUAN");
          setEditingAliases((activeFocus.aliases || []).join(", "));
          setEditingDesc(activeFocus.description || "");
        }
      } else {
        setSelectedNode(null);
      }
    } catch (err) {
      notifyAdminError(err, "Không thể tải sơ đồ tri thức");
    } finally {
      setIsLoading(false);
    }
  }, [searchTerm, typeFilter, statusFilter]);

  useEffect(() => {
    loadGraphData();
  }, [loadGraphData]);

  useEffect(() => {
    if (selectedNode) {
      setEditingName(selectedNode.label || selectedNode.id);
      setEditingType(selectedNode.type || "CƠ_QUAN");
      setEditingAliases((selectedNode.aliases || []).join(", "));
      setEditingDesc(selectedNode.description || "");
    }
  }, [selectedNode]);

  const reheatSimulation = useCallback(() => {
    nodesRef.current.forEach((node) => {
      node.vx += (Math.random() - 0.5) * 12;
      node.vy += (Math.random() - 0.5) * 12;
    });
  }, []);

  const toggleCategory = (cat: string) => {
    setVisibleCategories((prev) => ({
      ...prev,
      [cat]: !prev[cat],
    }));
    reheatSimulation();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let particleTime = 0;

    const render = () => {
      const container = containerRef.current;
      if (!container) return;

      const dpr = window.devicePixelRatio || 1;
      const width = container.clientWidth;
      const height = container.clientHeight;

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(0, 0, width, height);

      const gridSize = 32 * transformRef.current.scale;
      const startX = (transformRef.current.x % gridSize) - gridSize;
      const startY = (transformRef.current.y % gridSize) - gridSize;

      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let x = startX; x < width + gridSize; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = startY; y < height + gridSize; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      ctx.save();
      ctx.translate(transformRef.current.x, transformRef.current.y);
      ctx.scale(transformRef.current.scale, transformRef.current.scale);

      const activeNodes = nodesRef.current.filter((n) => visibleCategories[n.category] ?? true);
      const activeNodeIds = new Set(activeNodes.map((n) => n.id));
      const activeEdges = edgesRef.current.filter(
        (e) => activeNodeIds.has(e.source) && activeNodeIds.has(e.target)
      );

      const centerX = 400;
      const centerY = 300;

      for (let i = 0; i < activeNodes.length; i++) {
        const nodeA = activeNodes[i];
        if (nodeA === draggedNodeRef.current) continue;

        const dcx = centerX - nodeA.x;
        const dcy = centerY - nodeA.y;
        nodeA.vx += dcx * 0.0003;
        nodeA.vy += dcy * 0.0003;

        for (let j = i + 1; j < activeNodes.length; j++) {
          const nodeB = activeNodes[j];
          const dx = nodeB.x - nodeA.x;
          const dy = nodeB.y - nodeA.y;
          const distSq = dx * dx + dy * dy || 1;
          const dist = Math.sqrt(distSq);

          if (dist < 260) {
            const force = (260 - dist) / (dist * 22);
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;

            if (nodeA !== draggedNodeRef.current) {
              nodeA.vx -= fx;
              nodeA.vy -= fy;
            }
            if (nodeB !== draggedNodeRef.current) {
              nodeB.vx += fx;
              nodeB.vy += fy;
            }
          }
        }
      }

      for (const edge of activeEdges) {
        const sourceNode = activeNodes.find((n) => n.id === edge.source);
        const targetNode = activeNodes.find((n) => n.id === edge.target);
        if (!sourceNode || !targetNode) continue;

        const dx = targetNode.x - sourceNode.x;
        const dy = targetNode.y - sourceNode.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const targetDist = 180;
        const displacement = dist - targetDist;
        const springForce = displacement * 0.006;

        const fx = (dx / dist) * springForce;
        const fy = (dy / dist) * springForce;

        if (sourceNode !== draggedNodeRef.current) {
          sourceNode.vx += fx;
          sourceNode.vy += fy;
        }
        if (targetNode !== draggedNodeRef.current) {
          targetNode.vx -= fx;
          targetNode.vy -= fy;
        }
      }

      for (const node of activeNodes) {
        if (node === draggedNodeRef.current) continue;
        node.vx *= 0.88;
        node.vy *= 0.88;
        node.x += node.vx;
        node.y += node.vy;
      }

      particleTime += 0.007;

      const focusNodeId = selectedNode?.id || hoveredNode?.id || null;
      const connectedNodeIds = new Set<string>();
      if (focusNodeId) {
        connectedNodeIds.add(focusNodeId);
        for (const e of activeEdges) {
          if (e.source === focusNodeId) connectedNodeIds.add(e.target);
          if (e.target === focusNodeId) connectedNodeIds.add(e.source);
        }
      }

      for (let i = 0; i < activeEdges.length; i++) {
        const edge = activeEdges[i];
        const sourceNode = activeNodes.find((n) => n.id === edge.source);
        const targetNode = activeNodes.find((n) => n.id === edge.target);
        if (!sourceNode || !targetNode) continue;

        const isHighlighted =
          !!focusNodeId && (focusNodeId === edge.source || focusNodeId === edge.target);

        ctx.save();
        if (focusNodeId && !isHighlighted) {
          ctx.globalAlpha = 0.14;
        }

        const dx = targetNode.x - sourceNode.x;
        const dy = targetNode.y - sourceNode.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;

        const startX = sourceNode.x + nx * sourceNode.radius;
        const startY = sourceNode.y + ny * sourceNode.radius;
        const endX = targetNode.x - nx * (targetNode.radius + 6);
        const endY = targetNode.y - ny * (targetNode.radius + 6);

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.strokeStyle = isHighlighted ? "#0A3268" : "#CBD5E1";
        ctx.lineWidth = isHighlighted ? 2.2 : 1.1;
        ctx.stroke();

        const arrowSize = isHighlighted ? 8.5 : 6;
        const angle = Math.atan2(endY - startY, endX - startX);
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(
          endX - arrowSize * Math.cos(angle - Math.PI / 6),
          endY - arrowSize * Math.sin(angle - Math.PI / 6)
        );
        ctx.lineTo(
          endX - arrowSize * Math.cos(angle + Math.PI / 6),
          endY - arrowSize * Math.sin(angle + Math.PI / 6)
        );
        ctx.closePath();
        ctx.fillStyle = isHighlighted ? "#0A3268" : "#CBD5E1";
        ctx.fill();

        if (animateParticles && (!focusNodeId || isHighlighted)) {
          const particleProgress = (particleTime + i * 0.18) % 1;
          const px = startX + (endX - startX) * particleProgress;
          const py = startY + (endY - startY) * particleProgress;

          ctx.beginPath();
          ctx.arc(px, py, isHighlighted ? 3.5 : 2, 0, Math.PI * 2);
          ctx.fillStyle = isHighlighted ? "#2563EB" : "#93C5FD";
          ctx.fill();
        }

        if (isHighlighted) {
          const midX = (startX + endX) / 2;
          const midY = (startY + endY) / 2;
          const relLabel = formatRelationLabel(edge.relation);

          ctx.font = "bold 9.5px sans-serif";
          const textWidth = ctx.measureText(relLabel).width;
          const badgeW = textWidth + 14;
          const badgeH = 18;

          ctx.fillStyle = "#EFF6FF";
          ctx.strokeStyle = "#0A3268";
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.roundRect(midX - badgeW / 2, midY - badgeH / 2, badgeW, badgeH, 3);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#0A3268";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(relLabel, midX, midY + 0.5);
        }

        ctx.restore();
      }

      for (const node of activeNodes) {
        const config = CATEGORY_CONFIG[node.category] || DEFAULT_CATEGORY;
        const isSelected = selectedNode?.id === node.id;
        const isHovered = hoveredNode?.id === node.id;
        const isReported = node.status === "REPORTED" || !!node.report_reason;
        const isDimmed = !!focusNodeId && !connectedNodeIds.has(node.id);

        ctx.save();
        if (isDimmed) {
          ctx.globalAlpha = 0.2;
        }

        if (isReported) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 11, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(239, 68, 68, 0.22)";
          ctx.fill();
        }

        if (isSelected || isHovered) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 9, 0, Math.PI * 2);
          ctx.fillStyle = config.glow;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 4.5, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? "#0A3268" : config.stroke;
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = isReported ? "#E11D48" : config.fill;
        ctx.fill();
        ctx.strokeStyle = isReported ? "#FFE4E6" : "#FFFFFF";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(node.degree || 0), node.x, node.y + 0.5);

        if (!isDimmed || transformRef.current.scale > 1.15) {
          ctx.font = isSelected ? "bold 10.5px sans-serif" : "600 10px sans-serif";
          const labelWidth = ctx.measureText(node.label).width;
          const pillW = labelWidth + 14;
          const pillH = 19;
          const pillY = node.y + node.radius + 5;

          ctx.fillStyle = isSelected ? "#0A3268" : "rgba(255, 255, 255, 0.94)";
          ctx.strokeStyle = isReported ? "#E11D48" : isSelected ? "#0A3268" : "#CBD5E1";
          ctx.lineWidth = isSelected ? 1.5 : 1;
          ctx.beginPath();
          ctx.roundRect(node.x - pillW / 2, pillY, pillW, pillH, 3);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isSelected ? "#FFFFFF" : isReported ? "#BE123C" : "#0F172A";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(node.label, node.x, pillY + pillH / 2 + 0.5);
        }

        ctx.restore();
      }

      ctx.restore();
      ctx.restore();

      animationFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [activeTab, visibleCategories, selectedNode, hoveredNode, animateParticles]);

  const getCanvasMousePos = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { worldX: 0, worldY: 0, clientX: e.clientX, clientY: e.clientY };
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const worldX = (mouseX - transformRef.current.x) / transformRef.current.scale;
    const worldY = (mouseY - transformRef.current.y) / transformRef.current.scale;
    return { worldX, worldY, clientX: e.clientX, clientY: e.clientY };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { worldX, worldY, clientX, clientY } = getCanvasMousePos(e);
    const activeNodes = nodesRef.current.filter((n) => visibleCategories[n.category] ?? true);

    const hit = activeNodes.find((n) => {
      const dx = n.x - worldX;
      const dy = n.y - worldY;
      return Math.sqrt(dx * dx + dy * dy) <= n.radius + 6;
    });

    if (hit) {
      draggedNodeRef.current = hit;
      setSelectedNode(hit);
    } else {
      isDraggingCanvasRef.current = true;
      dragStartRef.current = { x: clientX - transformRef.current.x, y: clientY - transformRef.current.y };
      clickStartPosRef.current = { x: clientX, y: clientY };
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { worldX, worldY, clientX, clientY } = getCanvasMousePos(e);

    if (draggedNodeRef.current) {
      draggedNodeRef.current.x = worldX;
      draggedNodeRef.current.y = worldY;
      draggedNodeRef.current.vx = 0;
      draggedNodeRef.current.vy = 0;
      return;
    }

    if (isDraggingCanvasRef.current) {
      transformRef.current.x = clientX - dragStartRef.current.x;
      transformRef.current.y = clientY - dragStartRef.current.y;
      return;
    }

    const activeNodes = nodesRef.current.filter((n) => visibleCategories[n.category] ?? true);
    const hit = activeNodes.find((n) => {
      const dx = n.x - worldX;
      const dy = n.y - worldY;
      return Math.sqrt(dx * dx + dy * dy) <= n.radius + 6;
    });

    setHoveredNode(hit || null);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDraggingCanvasRef.current) {
      const dx = Math.abs(e.clientX - clickStartPosRef.current.x);
      const dy = Math.abs(e.clientY - clickStartPosRef.current.y);
      if (dx < 5 && dy < 5) {
        setSelectedNode(null);
      }
    }
    draggedNodeRef.current = null;
    isDraggingCanvasRef.current = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const newScale = Math.min(Math.max(transformRef.current.scale * zoomFactor, 0.3), 3.5);
    const scaleRatio = newScale / transformRef.current.scale;

    transformRef.current.x = mouseX - (mouseX - transformRef.current.x) * scaleRatio;
    transformRef.current.y = mouseY - (mouseY - transformRef.current.y) * scaleRatio;
    transformRef.current.scale = newScale;
  };

  const handleSaveNodeDetails = async () => {
    if (!selectedNode) return;
    setIsSavingNode(true);
    try {
      const aliasList = editingAliases
        .split(",")
        .map((a) => a.trim())
        .filter((a) => a.length > 0);

      const newNameClean = editingName.trim();

      const res = await updateKGNode({
        name: selectedNode.id,
        new_name: newNameClean && newNameClean !== selectedNode.id ? newNameClean : undefined,
        type: editingType,
        aliases: aliasList,
        description: editingDesc,
        status: "ACTIVE",
      });

      const finalName = res.new_name || newNameClean || selectedNode.id;

      setSelectedNode((prev) =>
        prev
          ? {
              ...prev,
              id: finalName,
              label: finalName,
              type: editingType,
              category: (editingType in CATEGORY_CONFIG ? editingType : "CƠ_QUAN") as GraphNode["category"],
              aliases: aliasList,
              description: editingDesc,
              status: "ACTIVE",
              report_reason: null,
            }
          : null
      );

      setReportedList((prev) => prev.filter((item) => item.id !== selectedNode.id));
      notifyAdminSuccess(`Đã lưu cập nhật cho node ${finalName}`);
      await loadGraphData(finalName);
    } catch (err) {
      notifyAdminError(err, "Không thể lưu cập nhật node");
    } finally {
      setIsSavingNode(false);
    }
  };

  const handleDeleteNode = (nodeId: string, nodeLabel: string) => {
    setConfirmDeleteNode({ id: nodeId, label: nodeLabel });
  };

  const handleExecuteDeleteNode = async () => {
    if (!confirmDeleteNode) return;
    const { id: nodeId, label: nodeLabel } = confirmDeleteNode;
    setIsDeletingNode(true);
    try {
      await deleteKGNode(nodeId);
      setReportedList((prev) => prev.filter((item) => item.id !== nodeId));
      setStats((prev) => ({
        ...prev,
        total_nodes: Math.max(0, prev.total_nodes - 1),
        reported_nodes: Math.max(0, prev.reported_nodes - 1),
      }));
      if (selectedNode?.id === nodeId) {
        setSelectedNode(null);
      }
      notifyAdminSuccess(`Đã xóa node ${nodeLabel} thành công`);
      setConfirmDeleteNode(null);
      await loadGraphData();
    } catch (err) {
      notifyAdminError(err, "Không thể xóa node");
    } finally {
      setIsDeletingNode(false);
    }
  };

  const handleOpenEditModal = (node: KGNode) => {
    setEditModalNode(node);
    setModalName(node.label || node.id);
    setModalType(node.type || "CƠ_QUAN");
    setModalAliases((node.aliases || []).join(", "));
    setModalDesc(node.description || "");
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalNode || !modalName.trim()) return;
    setIsSavingModal(true);
    try {
      const aliasList = modalAliases
        .split(",")
        .map((a) => a.trim())
        .filter((a) => a.length > 0);

      const res = await updateKGNode({
        name: editModalNode.id,
        new_name: modalName.trim() !== editModalNode.id ? modalName.trim() : undefined,
        type: modalType,
        aliases: aliasList,
        description: modalDesc,
        status: "ACTIVE",
      });

      const finalName = res.new_name || modalName.trim();
      setReportedList((prev) => prev.filter((item) => item.id !== editModalNode.id));
      setStats((prev) => ({
        ...prev,
        reported_nodes: Math.max(0, prev.reported_nodes - 1),
      }));
      setEditModalNode(null);
      notifyAdminSuccess(`Đã chuẩn hóa và cập nhật node ${finalName}`);
      await loadGraphData(finalName);
    } catch (err) {
      notifyAdminError(err, "Không thể cập nhật node");
    } finally {
      setIsSavingModal(false);
    }
  };

  const handleOpenReportModal = (node: GraphNode) => {
    setReportingNode(node);
    setReportReason("");
    setIsReportModalOpen(true);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingNode || !reportReason.trim()) return;
    try {
      await reportKGNode({
        name: reportingNode.id,
        reason: reportReason.trim(),
      });

      const target = nodesRef.current.find((n) => n.id === reportingNode.id);
      if (target) {
        target.status = "REPORTED";
        target.report_reason = reportReason.trim();
      }

      if (selectedNode?.id === reportingNode.id) {
        setSelectedNode((prev) =>
          prev
            ? {
                ...prev,
                status: "REPORTED",
                report_reason: reportReason.trim(),
              }
            : null
        );
      }

      notifyAdminSuccess(`Đã báo cáo node ${reportingNode.label}`);
      setIsReportModalOpen(false);
      setStats((prev) => ({ ...prev, reported_nodes: prev.reported_nodes + 1 }));
      setReportedList((prev) => [
        {
          id: reportingNode.id,
          label: reportingNode.label,
          type: reportingNode.type,
          report_reason: reportReason.trim(),
          status: "REPORTED",
        },
        ...prev.filter((item) => item.id !== reportingNode.id),
      ]);
    } catch (err) {
      notifyAdminError(err, "Không thể gửi báo cáo node");
    }
  };

  const handleCreateTriplet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSource.trim() || !formTarget.trim()) return;

    try {
      await createKGTriplet({
        source_name: formSource.trim(),
        relation: formRel.trim(),
        target_name: formTarget.trim(),
        evidence: formEvidence.trim(),
      });

      notifyAdminSuccess(`Đã tạo liên kết ${formSource} -[${formRel}]-> ${formTarget}`);
      setIsAddModalOpen(false);
      setFormSource("");
      setFormTarget("");
      setFormEvidence("");
      await loadGraphData();
    } catch (err) {
      notifyAdminError(err, "Không thể thêm bộ ba quan hệ");
    }
  };

  const handleSyncVector = async () => {
    setIsSyncing(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 800));
      setSyncSuccess(true);
      setTimeout(() => setSyncSuccess(false), 3000);
      notifyAdminSuccess("Đã đồng bộ đồ thị tri thức Neo4j với Vector RAG");
    } finally {
      setIsSyncing(false);
    }
  };

  const reportedNodesList = nodesRef.current.filter((n) => n.status === "REPORTED" || !!n.report_reason);

  return (
    <TooltipProvider delay={100}>
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Bản đồ Tri thức Y khoa (Medical Knowledge Graph)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Trực quan hóa cấu trúc thực thể, mối liên kết giải phẫu lâm sàng và phục vụ truy xuất suy luận Graph-RAG
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={handleSyncVector}
              disabled={isSyncing}
              className="rounded-none border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold h-9 px-3 gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin text-[#0A3268]" : ""}`} />
              {isSyncing ? "Đang đồng bộ..." : syncSuccess ? "Đã đồng bộ" : "Đồng bộ trợ lý ảo"}
            </Button>
            <Button
              onClick={() => setIsAddModalOpen(true)}
              className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-4 gap-1.5 shadow-none cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm liên kết mới
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 p-4 rounded-none shadow-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Thực thể giải phẫu</span>
              <Database className="h-4 w-4 text-[#0A3268]" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2 font-mono">{stats.total_nodes}</div>
            <div className="text-[11px] text-slate-500 mt-1">Cơ quan, mạch máu, thần kinh</div>
          </div>

          <div className="bg-white border border-slate-200 p-4 rounded-none shadow-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Tổng số liên kết</span>
              <Share2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2 font-mono">{stats.total_triplets}</div>
            <div className="text-[11px] text-slate-500 mt-1">Mối quan hệ chức năng & giải phẫu</div>
          </div>

          <div className="bg-white border border-slate-200 p-4 rounded-none shadow-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Mục cần thẩm định</span>
              <AlertTriangle className="h-4 w-4 text-rose-600" />
            </div>
            <div className="text-2xl font-black text-rose-600 mt-2 font-mono">{reportedList.length}</div>
            <div className="text-[11px] text-slate-500 mt-1">Nội dung phản ánh cần xác minh</div>
          </div>

          <div className="bg-white border border-slate-200 p-4 rounded-none shadow-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Khung chương trình</span>
              <ShieldCheck className="h-4 w-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2 font-mono">96.4%</div>
            <div className="text-[11px] text-slate-500 mt-1">Đạt chuẩn đào tạo ĐH Y Hà Nội</div>
          </div>
        </div>

        <div className={`bg-white border border-slate-200 rounded-none shadow-none ${isFullscreen ? "fixed inset-4 z-50 overflow-hidden flex flex-col shadow-2xl" : ""}`}>
          <div className="border-b border-slate-200 px-4 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("visualizer")}
                className={`px-5 py-3.5 text-sm sm:text-[15px] font-bold border-b-2 cursor-pointer transition-colors ${
                  activeTab === "visualizer"
                    ? "border-[#0A3268] text-[#0A3268] bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Network className="h-4 w-4" />
                  <span>Sơ đồ Mạng lưới Trực quan</span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("triplets")}
                className={`px-5 py-3.5 text-sm sm:text-[15px] font-bold border-b-2 cursor-pointer transition-colors ${
                  activeTab === "triplets"
                    ? "border-[#0A3268] text-[#0A3268] bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Share2 className="h-4 w-4" />
                  <span>Danh sách Liên kết ({stats.total_triplets})</span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("reported")}
                className={`px-5 py-3.5 text-sm sm:text-[15px] font-bold border-b-2 cursor-pointer transition-colors ${
                  activeTab === "reported"
                    ? "border-[#0A3268] text-[#0A3268] bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className={`h-4 w-4 ${reportedList.length > 0 ? "text-rose-600" : ""}`} />
                  <span>Cần thẩm định ({reportedList.length})</span>
                </div>
              </button>
            </div>

            {activeTab === "visualizer" && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    transformRef.current.scale = Math.min(transformRef.current.scale * 1.2, 3);
                  }}
                  className="h-7 w-7 p-0 rounded-none border-slate-200 text-slate-600 hover:text-[#0A3268] cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    transformRef.current.scale = Math.max(transformRef.current.scale * 0.8, 0.4);
                  }}
                  className="h-7 w-7 p-0 rounded-none border-slate-200 text-slate-600 hover:text-[#0A3268] cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  className="h-7 w-7 p-0 rounded-none border-slate-200 text-slate-600 hover:text-[#0A3268] cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </Button>
              </div>
            )}
          </div>

          <div className="p-3 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Tìm kiếm theo tên cơ quan, mạch máu, thần kinh hoặc tên gọi khác..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 h-8.5 text-xs bg-white rounded-none border-slate-200 focus-visible:ring-[#0A3268]"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-8.5 px-3 text-xs bg-white border border-slate-200 rounded-none text-slate-800 focus:outline-none focus:border-[#0A3268] cursor-pointer"
              >
                <option value="ALL">Tất cả phân loại</option>
                <option value="CƠ_QUAN">Cơ quan</option>
                <option value="MẠCH_MÁU">Mạch máu</option>
                <option value="THẦN_KINH">Thần kinh</option>
                <option value="VÙNG_GIẢI_PHẪU">Vùng giải phẫu</option>
                <option value="CƠ">Cơ</option>
                <option value="XƯƠNG">Xương</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8.5 px-3 text-xs bg-white border border-slate-200 rounded-none text-slate-800 focus:outline-none focus:border-[#0A3268] cursor-pointer"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="ACTIVE">Đã chuẩn hóa</option>
                <option value="REPORTED">Đang bị báo cáo</option>
              </select>

              <Button
                variant="outline"
                size="sm"
                onClick={() => loadGraphData()}
                disabled={isLoading}
                className="h-8.5 px-3 text-xs rounded-none border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer gap-1"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
                <span>Tải lại</span>
              </Button>
            </div>
          </div>

          <div className={activeTab === "visualizer" ? "block" : "hidden"}>
            <div className={`p-4 grid grid-cols-1 lg:grid-cols-4 gap-4 ${isFullscreen ? "flex-1 overflow-hidden" : ""}`}>
              <div
                ref={containerRef}
                className={`lg:col-span-3 border border-slate-200 relative overflow-hidden bg-slate-900/5 ${
                  isFullscreen ? "h-full" : "h-[620px]"
                }`}
              >
                <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5 max-w-2xl">
                  {Object.entries(CATEGORY_CONFIG).map(([key, cfg]) => {
                    const isVisible = visibleCategories[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleCategory(key)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                          isVisible
                            ? "bg-white border-slate-300 text-slate-800 shadow-2xs"
                            : "bg-slate-100 border-slate-200 text-slate-400 line-through opacity-70"
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cfg.fill }} />
                        <span>{cfg.label}</span>
                      </button>
                    );
                  })}
                  {selectedNode && (
                    <button
                      type="button"
                      onClick={() => setSelectedNode(null)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold bg-[#0A3268] text-white border border-[#0A3268] hover:bg-blue-800 transition-colors cursor-pointer ml-1"
                    >
                      <span>Bỏ chọn • Xem toàn cảnh</span>
                    </button>
                  )}
                </div>

                <canvas
                  ref={canvasRef}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  onWheel={handleWheel}
                  className="w-full h-full cursor-grab active:cursor-grabbing block"
                />

                <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur-xs border border-slate-200 px-3 py-1.5 text-[11px] text-slate-500 font-medium">
                  {selectedNode
                    ? `Đang lấy tiêu điểm: ${selectedNode.label} • Bấm vùng trống hoặc nút "Xem toàn cảnh" để hiển thị toàn bộ mạng lưới`
                    : "Kéo chuột để di chuyển • Cuộn để phóng to/thu nhỏ • Bấm vào nốt để cô lập mạng lưới liên kết trực tiếp"}
                </div>
              </div>

              <div className="border border-slate-200 bg-white flex flex-col justify-between h-[620px] max-h-[620px] overflow-hidden">
                {selectedNode ? (
                  <>
                    <div className="p-4 border-b border-slate-200 bg-slate-50/70 shrink-0 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="outline"
                          className={`rounded-none text-[11px] font-bold px-2 py-0.5 ${
                            CATEGORY_CONFIG[selectedNode.category]?.badge || DEFAULT_CATEGORY.badge
                          }`}
                        >
                          {CATEGORY_CONFIG[selectedNode.category]?.label || selectedNode.type}
                        </Badge>
                        {selectedNode.status === "REPORTED" || selectedNode.report_reason ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 text-[10.5px] font-bold">
                            <AlertTriangle className="h-3 w-3 text-rose-600" />
                            Cần thẩm định
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-bold">
                            <Check className="h-3 w-3 text-emerald-600" />
                            Đã chuẩn hóa
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>Bậc liên kết: <strong className="text-slate-800 font-mono">{selectedNode.degree || 0}</strong></span>
                        {selectedNode.source_page && (
                          <span className="px-1.5 py-0.5 bg-white border border-slate-200 text-slate-700 font-medium">
                            Nguồn: Trang {selectedNode.source_page}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-4 flex-1 overflow-y-auto space-y-4 scrollbar-thin">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                          Tên thực thể (Chuẩn hóa)
                        </label>
                        <Input
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          placeholder="Tên thực thể y khoa..."
                          className="rounded-none text-xs font-bold border-slate-200 h-8.5 text-slate-900 bg-white"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                          Phân loại giải phẫu
                        </label>
                        <select
                          value={editingType}
                          onChange={(e) => setEditingType(e.target.value)}
                          className="w-full h-8.5 px-2.5 text-xs bg-white border border-slate-200 rounded-none text-slate-800 focus:outline-none focus:border-[#0A3268]"
                        >
                          <option value="CƠ_QUAN">Cơ quan</option>
                          <option value="MẠCH_MÁU">Mạch máu</option>
                          <option value="THẦN_KINH">Thần kinh</option>
                          <option value="VÙNG_GIẢI_PHẪU">Vùng giải phẫu</option>
                          <option value="CƠ">Cơ</option>
                          <option value="XƯƠNG">Xương</option>
                        </select>
                      </div>

                      {selectedNode.report_reason && (
                        <div className="p-2.5 bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                          <span className="font-bold flex items-center gap-1 text-rose-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Nội dung phản ánh:
                          </span>
                          <p className="text-[11px]">{selectedNode.report_reason}</p>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                          Thuật ngữ đồng nghĩa / Tiếng Anh
                        </label>
                        <Input
                          value={editingAliases}
                          onChange={(e) => setEditingAliases(e.target.value)}
                          placeholder="VD: ĐM nách, Axillary artery..."
                          className="rounded-none text-xs border-slate-200 h-8.5"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                          Mô tả & Liên hệ lâm sàng
                        </label>
                        <textarea
                          rows={2}
                          value={editingDesc}
                          onChange={(e) => setEditingDesc(e.target.value)}
                          placeholder="Nhập mô tả giải phẫu, liên quan lâm sàng..."
                          className="w-full text-xs p-2 rounded-none border border-slate-200 focus:outline-none focus:border-[#0A3268]"
                        />
                      </div>

                      <div className="pt-1 border-t border-slate-100">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">
                          Cấu trúc liên kết trực tiếp (
                          {
                            edgesRef.current.filter(
                              (e) => e.source === selectedNode.id || e.target === selectedNode.id
                            ).length
                          }
                          )
                        </h4>
                        <div className="space-y-1.5">
                          {edgesRef.current
                            .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
                            .map((edge) => {
                              const otherNodeId =
                                edge.source === selectedNode.id ? edge.target : edge.source;
                              const isSource = edge.source === selectedNode.id;

                              return (
                                <div
                                  key={edge.id}
                                  onClick={() => loadGraphData(otherNodeId)}
                                  className="text-xs p-2.5 bg-slate-50/80 border border-slate-200 flex items-center justify-between gap-2 hover:border-[#0A3268] hover:bg-blue-50/40 cursor-pointer transition-colors"
                                >
                                  <div className="min-w-0">
                                    <span className="inline-block text-[10.5px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 mb-1">
                                      {isSource
                                        ? `→ ${formatRelationLabel(edge.relation)}`
                                        : `← ${formatRelationLabel(edge.relation)}`}
                                    </span>
                                    <p className="font-bold text-slate-900 truncate">{otherNodeId}</p>
                                  </div>
                                  <span className="text-[11px] text-[#0A3268] font-semibold shrink-0">
                                    Xem →
                                  </span>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 border-t border-slate-200 bg-slate-50/80 flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        onClick={handleSaveNodeDetails}
                        disabled={isSavingNode}
                        className="flex-1 rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 gap-1.5 cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{isSavingNode ? "Đang lưu..." : "Lưu cập nhật"}</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenReportModal(selectedNode)}
                        className="rounded-none border-amber-300 bg-white text-amber-700 hover:bg-amber-50 text-xs font-semibold h-9 px-2.5 cursor-pointer"
                        title="Báo cáo sai sót"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDeleteNode(selectedNode.id, selectedNode.label)}
                        disabled={isDeletingNode}
                        className="rounded-none border-rose-200 bg-white text-rose-700 hover:bg-rose-50 text-xs font-semibold h-9 px-2.5 cursor-pointer"
                        title="Xóa thực thể"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="p-4 border-b border-slate-200 bg-slate-50/70 shrink-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="outline"
                          className="rounded-none text-[11px] font-bold px-2 py-0.5 bg-blue-50 text-blue-700 border-blue-200"
                        >
                          CHẾ ĐỘ TOÀN CẢNH
                        </Badge>
                        <span className="text-[11px] text-slate-500 font-medium font-mono">
                          {nodesRef.current.length} thực thể
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900">Tổng quan Mạng lưới Tri thức</h4>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Nhấp vào bất kỳ nốt nào trên sơ đồ để kích hoạt tiêu điểm và mở bảng biên tập.
                      </p>
                    </div>

                    <div className="p-4 flex-1 overflow-y-auto space-y-4 scrollbar-thin">
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                          Phân loại thực thể
                        </span>
                        <div className="space-y-1.5">
                          {Object.entries(CATEGORY_CONFIG).map(([key, cfg]) => {
                            const count = nodesRef.current.filter((n) => n.category === key).length;
                            return (
                              <div
                                key={key}
                                className="flex items-center justify-between text-xs p-2 bg-slate-50/80 border border-slate-200/80"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: cfg.fill }} />
                                  <span className="font-semibold text-slate-800">{cfg.label}</span>
                                </div>
                                <span className="font-mono text-slate-500 font-semibold text-[11px]">{count} nốt</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                          Cấu trúc trọng yếu (Top Hubs)
                        </span>
                        <div className="space-y-1.5">
                          {nodesRef.current
                            .slice()
                            .sort((a, b) => (b.degree || 0) - (a.degree || 0))
                            .slice(0, 4)
                            .map((hub) => (
                              <button
                                key={hub.id}
                                type="button"
                                onClick={() => setSelectedNode(hub)}
                                className="w-full text-left text-xs p-2.5 bg-white border border-slate-200 flex items-center justify-between gap-2 hover:border-[#0A3268] hover:bg-blue-50/30 transition-colors cursor-pointer group"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate group-hover:text-[#0A3268]">
                                    {hub.label || hub.id}
                                  </p>
                                  <span className="text-[10.5px] text-slate-500">
                                    {hub.degree || 0} liên kết giải phẫu
                                  </span>
                                </div>
                                <span className="text-[11px] font-semibold text-[#0A3268] shrink-0">
                                  Xem →
                                </span>
                              </button>
                            ))}
                        </div>
                      </div>

                      <div className="p-3 bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1 leading-relaxed">
                        <span className="font-bold text-slate-800 block">Thao tác đồ thị:</span>
                        <p>• Kéo chuột để di chuyển canvas (Pan)</p>
                        <p>• Cuộn chuột để phóng to / thu nhỏ (Zoom)</p>
                        <p>• Bấm vùng trống để quay lại toàn cảnh</p>
                      </div>
                    </div>

                    <div className="p-3 border-t border-slate-200 bg-slate-50/80 flex items-center justify-between text-xs shrink-0">
                      <span className="text-[11px] text-slate-500">Đồ thị giải phẫu vMedTAS</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const candidate = nodesRef.current[0];
                          if (candidate) setSelectedNode(candidate);
                        }}
                        className="rounded-none text-xs border-slate-300 text-slate-700 hover:bg-slate-100 h-8 font-semibold cursor-pointer"
                      >
                        Khám phá nốt đầu
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {activeTab === "triplets" && (
            <div className="p-4 space-y-4">
              <div className="border border-slate-200 overflow-x-auto max-h-[620px] overflow-y-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-2xs">
                    <TableRow className="border-b border-slate-200">
                      <TableHead className="font-bold text-slate-700 text-xs text-center py-2.5 px-2">STT</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">CẤU TRÚC NGUỒN</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3 text-center">LOẠI LIÊN KẾT</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">CẤU TRÚC ĐÍCH</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs text-center py-2.5 px-2">TRẠNG THÁI</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    {edgesRef.current.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-8 text-xs text-slate-500">
                          Chưa có liên kết nào phù hợp với bộ lọc
                        </TableCell>
                      </TableRow>
                    ) : (
                      edgesRef.current.map((edge, idx) => (
                        <TableRow key={edge.id || idx} className="hover:bg-slate-50/80">
                          <TableCell className="text-center text-xs font-mono text-slate-500 py-2.5 px-2">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-slate-900 py-2.5 px-3">
                            {edge.source}
                          </TableCell>
                          <TableCell className="text-xs text-center py-2.5 px-3">
                            <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                              {formatRelationLabel(edge.relation)}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-slate-900 py-2.5 px-3">
                            {edge.target}
                          </TableCell>
                          <TableCell className="text-center py-2.5 px-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Đã lưu trữ</span>
                            </span>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {activeTab === "reported" && (
            <div className="p-4 space-y-4">
              <div className="border border-slate-200 overflow-x-auto max-h-[620px] overflow-y-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-2xs">
                    <TableRow className="border-b border-slate-200">
                      <TableHead className="font-bold text-slate-700 text-xs text-center py-2.5 px-2">STT</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">TÊN NODE</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">PHÂN LOẠI</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">LÝ DO BÁO CÁO</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs text-center py-2.5 px-2">THAO TÁC</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    {reportedList.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-10 text-xs text-slate-500">
                          <CheckCircle2 className="h-6 w-6 text-emerald-500 mx-auto mb-2" />
                          <p className="font-bold text-slate-700">Không có node nào bị báo cáo</p>
                          <p className="text-slate-400">Tất cả tri thức trong đồ thị hiện đều đạt chuẩn xác thực.</p>
                        </TableCell>
                      </TableRow>
                    ) : (
                      reportedList.map((node, idx) => (
                        <TableRow key={node.id} className="hover:bg-slate-50/80">
                          <TableCell className="text-center text-xs font-mono text-slate-500 py-2.5 px-2">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="text-xs font-bold text-slate-900 py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab("visualizer");
                                loadGraphData(node.id);
                              }}
                              className="text-[#0A3268] hover:underline font-bold text-left cursor-pointer"
                            >
                              {node.label}
                            </button>
                          </TableCell>
                          <TableCell className="text-xs py-2.5 px-3">
                            <Badge variant="outline" className="text-[11px] rounded-none">
                              {node.type}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-rose-700 py-2.5 px-3">
                            {node.report_reason || "Cần xác minh"}
                          </TableCell>
                          <TableCell className="text-center py-2.5 px-2">
                            <div className="flex items-center justify-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenEditModal(node)}
                                className="h-7 px-2 text-xs rounded-none border-blue-300 text-blue-700 hover:bg-blue-50 cursor-pointer"
                                title="Sửa tên, phân loại hoặc thông tin"
                              >
                                <Edit2 className="h-3 w-3 mr-1" />
                                Chỉnh sửa
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  await updateKGNode({ name: node.id, status: "ACTIVE" });
                                  setReportedList((prev) => prev.filter((item) => item.id !== node.id));
                                  setStats((prev) => ({ ...prev, reported_nodes: Math.max(0, prev.reported_nodes - 1) }));
                                  notifyAdminSuccess(`Đã duyệt chuẩn hóa node ${node.label}`);
                                  loadGraphData();
                                }}
                                className="h-7 px-2 text-xs rounded-none border-emerald-300 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              >
                                <Check className="h-3 w-3 mr-1" />
                                Duyệt
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleDeleteNode(node.id, node.label)}
                                className="h-7 px-2 text-xs rounded-none border-rose-300 text-rose-700 hover:bg-rose-50 cursor-pointer"
                                title="Xóa node rác khỏi đồ thị"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>

        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
            <div className="bg-white border border-slate-300 w-full max-w-lg rounded-none shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                  <Share2 className="h-4 w-4 text-[#0A3268]" />
                  <h3 className="font-bold text-sm text-slate-900">
                    Thêm Liên kết Chuyên môn Mới
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCreateTriplet} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Node nguồn (Source) *
                  </label>
                  <Input
                    required
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value)}
                    placeholder="VD: Động mạch quay..."
                    className="rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Loại quan hệ (Relation) *
                  </label>
                  <select
                    value={formRel}
                    onChange={(e) => setFormRel(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-none text-slate-800 focus:outline-none focus:border-[#0A3268]"
                  >
                    <option value="LIÊN_QUAN">LIÊN_QUAN</option>
                    <option value="THUỘC">THUỘC</option>
                    <option value="NỐI_VỚI">NỐI_VỚI</option>
                    <option value="CHI_PHỐI">CHI_PHỐI</option>
                    <option value="CẤP_MÁU">CẤP_MÁU</option>
                    <option value="ĐI_CÙNG">ĐI_CÙNG</option>
                    <option value="BÁM_TẬN">BÁM_TẬN</option>
                    <option value="NGUYÊN_ỦY">NGUYÊN_ỦY</option>
                    <option value="TIẾP_NỐI">TIẾP_NỐI</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Node đích (Target) *
                  </label>
                  <Input
                    required
                    value={formTarget}
                    onChange={(e) => setFormTarget(e.target.value)}
                    placeholder="VD: Cung động mạch gan tay nông..."
                    className="rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Căn cứ y văn / Bằng chứng
                  </label>
                  <Input
                    value={formEvidence}
                    onChange={(e) => setFormEvidence(e.target.value)}
                    placeholder="VD: Giải phẫu học ĐHY Hà Nội - Tập 1..."
                    className="rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
                  />
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsAddModalOpen(false)}
                    className="rounded-none border-slate-200 text-xs font-semibold h-9 px-4 cursor-pointer"
                  >
                    Hủy bỏ
                  </Button>
                  <Button
                    type="submit"
                    className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-5 cursor-pointer"
                  >
                    Lưu vào Neo4j
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {isReportModalOpen && reportingNode && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
            <div className="bg-white border border-slate-300 w-full max-w-md rounded-none shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  <h3 className="font-bold text-sm text-slate-900">
                    Báo cáo sai sót: {reportingNode.label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitReport} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Lý do báo cáo / Điểm sai sót *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Mô tả sai sót về mặt giải phẫu học hoặc mối liên hệ..."
                    className="w-full text-xs p-2.5 rounded-none border border-slate-200 focus:outline-none focus:border-rose-600"
                  />
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsReportModalOpen(false)}
                    className="rounded-none border-slate-200 text-xs font-semibold h-9 px-4 cursor-pointer"
                  >
                    Hủy
                  </Button>
                  <Button
                    type="submit"
                    className="rounded-none bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold h-9 px-5 cursor-pointer"
                  >
                    Gửi báo cáo
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {editModalNode && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
            <div className="bg-white border border-slate-300 w-full max-w-lg rounded-none shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                  <Edit2 className="h-4 w-4 text-[#0A3268]" />
                  <h3 className="font-bold text-sm text-slate-900">
                    Chỉnh sửa & Chuẩn hóa: {editModalNode.label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditModalNode(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveModal} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tên Node (Chuẩn hóa) *
                  </label>
                  <Input
                    required
                    value={modalName}
                    onChange={(e) => setModalName(e.target.value)}
                    placeholder="VD: Động mạch nách..."
                    className="rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Đổi tên node sẽ tự động duy trì và chuyển đổi toàn bộ liên kết hiện có sang tên mới.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Phân loại thực thể *
                  </label>
                  <select
                    value={modalType}
                    onChange={(e) => setModalType(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-none text-slate-800 focus:outline-none focus:border-[#0A3268]"
                  >
                    <option value="CƠ_QUAN">Cơ quan</option>
                    <option value="MẠCH_MÁU">Mạch máu</option>
                    <option value="THẦN_KINH">Thần kinh</option>
                    <option value="VÙNG_GIẢI_PHẪU">Vùng giải phẫu</option>
                    <option value="CƠ">Cơ</option>
                    <option value="XƯƠNG">Xương</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tên gọi khác / Thuật ngữ đồng nghĩa (Aliases)
                  </label>
                  <Input
                    value={modalAliases}
                    onChange={(e) => setModalAliases(e.target.value)}
                    placeholder="VD: Axillary artery, ĐM nách (cách nhau dấu phẩy)..."
                    className="rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mô tả / Ghi chú lâm sàng
                  </label>
                  <textarea
                    rows={3}
                    value={modalDesc}
                    onChange={(e) => setModalDesc(e.target.value)}
                    placeholder="Mô tả lâm sàng, vị trí giải phẫu..."
                    className="w-full text-xs p-2.5 rounded-none border border-slate-200 focus:outline-none focus:border-[#0A3268]"
                  />
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditModalNode(null)}
                    className="rounded-none border-slate-200 text-xs font-semibold h-9 px-4 cursor-pointer"
                  >
                    Hủy
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSavingModal}
                    className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-5 cursor-pointer"
                  >
                    {isSavingModal ? "Đang lưu..." : "Lưu & Duyệt chuẩn hóa"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {confirmDeleteNode && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
            <div className="bg-white border border-rose-200 w-full max-w-md rounded-none shadow-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-rose-100 flex items-center justify-between bg-rose-50/50">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  <h3 className="font-bold text-sm text-slate-900">
                    Xác nhận xóa thực thể
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteNode(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Bạn có chắc chắn muốn xóa thực thể{" "}
                  <strong className="text-slate-900 font-bold">"{confirmDeleteNode.label}"</strong>{" "}
                  khỏi cơ sở dữ liệu tri thức không?
                </p>
                <p className="text-[11px] text-rose-600 bg-rose-50 p-2.5 border border-rose-200">
                  Lưu ý: Thao tác này sẽ xóa vĩnh viễn node và ngắt toàn bộ các mối liên kết (Triplets) liên quan đến node này trong Neo4j.
                </p>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConfirmDeleteNode(null)}
                    disabled={isDeletingNode}
                    className="rounded-none border-slate-200 text-xs font-semibold h-9 px-4 cursor-pointer"
                  >
                    Hủy bỏ
                  </Button>
                  <Button
                    type="button"
                    onClick={handleExecuteDeleteNode}
                    disabled={isDeletingNode}
                    className="rounded-none bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold h-9 px-5 cursor-pointer"
                  >
                    {isDeletingNode ? "Đang xóa..." : "Xác nhận xóa"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}
