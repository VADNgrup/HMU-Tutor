"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Network,
  Share2,
  Database,
  Layers,
  Search,
  Filter,
  Plus,
  RefreshCw,
  Download,
  Eye,
  Edit2,
  Trash2,
  ExternalLink,
  BookOpen,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Info,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  SlidersHorizontal,
  X,
  Activity,
  FileText,
  ShieldCheck,
  Tag,
  Hash,
  Play,
  RotateCcw,
  Move,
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

export interface GraphNode {
  id: string;
  label: string;
  category: "disease" | "symptom" | "investigation" | "treatment" | "criterion";
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  code: string;
  degree: number;
  description: string;
  icdCode?: string;
  guidelineSource: string;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  predicate: string;
  weight: number;
  evidence: string;
}

export interface MedicalTriplet {
  id: string;
  code: string;
  subject: string;
  subjectCode: string;
  subjectType?: string;
  predicate: string;
  predicateType: "indication" | "diagnosis" | "contraindication" | "monitoring" | "manifestation" | "criteria";
  object: string;
  objectCode: string;
  objectType?: string;
  confidence: number;
  guidelineRef: string;
  sourceDocId: string;
  lastVerified: string;
}

const CATEGORY_CONFIG: Record<
  GraphNode["category"],
  { label: string; fill: string; stroke: string; glow: string; badge: string }
> = {
  disease: {
    label: "Bệnh lý",
    fill: "#0A3268",
    stroke: "#1E40AF",
    glow: "rgba(10, 50, 104, 0.35)",
    badge: "bg-blue-50 text-[#0A3268] border-blue-200",
  },
  symptom: {
    label: "Triệu chứng / Hội chứng",
    fill: "#DC2626",
    stroke: "#EF4444",
    glow: "rgba(220, 38, 38, 0.35)",
    badge: "bg-red-50 text-red-700 border-red-200",
  },
  treatment: {
    label: "Điều trị / Can thiệp",
    fill: "#059669",
    stroke: "#10B981",
    glow: "rgba(5, 150, 105, 0.35)",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  investigation: {
    label: "Cận lâm sàng",
    fill: "#7C3AED",
    stroke: "#8B5CF6",
    glow: "rgba(124, 58, 237, 0.35)",
    badge: "bg-purple-50 text-purple-700 border-purple-200",
  },
  criterion: {
    label: "Tiêu chuẩn vàng / Thang điểm",
    fill: "#D97706",
    stroke: "#F59E0B",
    glow: "rgba(217, 119, 6, 0.35)",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
  },
};

const INITIAL_NODES_DATA: Omit<GraphNode, "vx" | "vy" | "radius">[] = [
  {
    id: "n1",
    label: "Đợt cấp COPD",
    category: "disease",
    x: 400,
    y: 280,
    code: "DIS-RESP-001",
    degree: 8,
    description: "Tình trạng biến đổi cấp tính của các triệu chứng hô hấp ở bệnh nhân COPD vượt quá mức dao động thông thường hàng ngày.",
    icdCode: "J44.1",
    guidelineSource: "GOLD 2024 & QĐ 3914/QĐ-BYT",
  },
  {
    id: "n2",
    label: "Suy hô hấp tăng CO2 cấp",
    category: "symptom",
    x: 230,
    y: 170,
    code: "SYM-RESP-004",
    degree: 6,
    description: "Thiếu oxy máu kèm ứ trệ CO2 (PaCO2 > 45 mmHg và pH < 7.35) do suy bơm hô hấp.",
    icdCode: "J96.02",
    guidelineSource: "BTS/ICS Guidelines 2016/2023",
  },
  {
    id: "n3",
    label: "Thông khí không xâm nhập (NIV)",
    category: "treatment",
    x: 160,
    y: 380,
    code: "TRT-RESP-012",
    degree: 7,
    description: "Hỗ trợ thông khí cơ học qua mặt nạ không qua ống nội khí quản, ưu tiên chế độ BiPAP.",
    guidelineSource: "BTS/ICS & Bộ Y tế",
  },
  {
    id: "n4",
    label: "Khí máu động mạch (ABG)",
    category: "investigation",
    x: 390,
    y: 80,
    code: "INV-RESP-002",
    degree: 6,
    description: "Đo trực tiếp pH, PaCO2, PaO2, HCO3- để đánh giá toan kiềm và tình trạng trao đổi khí.",
    guidelineSource: "Giáo trình Nội khoa ĐHYHN",
  },
  {
    id: "n5",
    label: "pH < 7.35 & PaCO2 > 45mmHg",
    category: "criterion",
    x: 610,
    y: 150,
    code: "CRT-RESP-008",
    degree: 4,
    description: "Tiêu chuẩn toan hô hấp cấp cần can thiệp thông khí cơ học hỗ trợ khẩn cấp.",
    guidelineSource: "BTS/ICS Guidelines",
  },
  {
    id: "n6",
    label: "Corticosteroid toàn thân",
    category: "treatment",
    x: 640,
    y: 360,
    code: "TRT-RESP-019",
    degree: 4,
    description: "Prednisolone 40mg/ngày uống trong 5 ngày nhằm rút ngắn thời gian hồi phục và giảm tỷ lệ tái phát.",
    guidelineSource: "GOLD 2024",
  },
  {
    id: "n7",
    label: "Salbutamol + Ipratropium",
    category: "treatment",
    x: 400,
    y: 470,
    code: "TRT-RESP-005",
    degree: 6,
    description: "Phối hợp thuốc giãn phế quản SABA + SAMA khí dung cắt cơn nhanh trong suy hô hấp cấp.",
    guidelineSource: "GOLD 2024 & QĐ 3914/QĐ-BYT",
  },
  {
    id: "n8",
    label: "Hen phế quản cơn cấp",
    category: "disease",
    x: 720,
    y: 250,
    code: "DIS-RESP-003",
    degree: 5,
    description: "Cơn co thắt phế quản cấp tính đáp ứng với thuốc giãn phế quản, nguy cơ suy hô hấp thiếu oxy.",
    icdCode: "J45.901",
    guidelineSource: "GINA 2024 & QĐ 1851/QĐ-BYT",
  },
  {
    id: "n9",
    label: "Đặt nội khí quản (ETI)",
    category: "treatment",
    x: 70,
    y: 260,
    code: "TRT-RESP-024",
    degree: 3,
    description: "Chỉ định xâm nhập khi NIV thất bại, ngừng thở, rối loạn tri giác sâu hoặc huyết động không ổn định.",
    guidelineSource: "Quy trình Kỹ thuật ICU Bạch Mai",
  },
  {
    id: "n10",
    label: "Viêm phổi cộng đồng (CAP)",
    category: "disease",
    x: 230,
    y: 520,
    code: "DIS-RESP-007",
    degree: 4,
    description: "Nhiễm khuẩn nhu mô phổi mắc phải ở ngoài bệnh viện, nguyên nhân gây đợt cấp COPD phổ biến.",
    icdCode: "J18.9",
    guidelineSource: "Hội Hô hấp VN 2020",
  },
  {
    id: "n11",
    label: "Thang điểm CURB-65",
    category: "criterion",
    x: 90,
    y: 500,
    code: "CRT-RESP-031",
    degree: 3,
    description: "Đánh giá mức độ nặng viêm phổi: Ý thức, Ure, Tần số thở, Huyết áp, Tuổi ≥ 65.",
    guidelineSource: "BTS Guidelines for CAP",
  },
  {
    id: "n12",
    label: "Hô hấp ký FEV1/FVC < 0.70",
    category: "criterion",
    x: 580,
    y: 470,
    code: "CRT-RESP-002",
    degree: 3,
    description: "Tiêu chuẩn vàng xác định tắc nghẽn đường thở cố định sau nghiệm pháp phục hồi phế quản.",
    guidelineSource: "GOLD 2024 Tiêu chuẩn vàng",
  },
];

const INITIAL_EDGES: GraphEdge[] = [
  { id: "e1", source: "n1", target: "n2", predicate: "dẫn đến biến chứng", weight: 0.95, evidence: "GOLD 2024 Mục 3.2" },
  { id: "e2", source: "n2", target: "n3", predicate: "chỉ định đầu tay", weight: 0.98, evidence: "BTS/ICS Khuyến cáo 1" },
  { id: "e3", source: "n4", target: "n5", predicate: "xác định trị số", weight: 0.99, evidence: "Harrison Nội khoa" },
  { id: "e4", source: "n5", target: "n2", predicate: "tiêu chuẩn chẩn đoán", weight: 0.96, evidence: "BTS/ICS Bảng 2" },
  { id: "e5", source: "n1", target: "n7", predicate: "điều trị nền tảng", weight: 0.92, evidence: "QĐ 3914/QĐ-BYT" },
  { id: "e6", source: "n1", target: "n6", predicate: "khuyến cáo dùng", weight: 0.90, evidence: "GOLD 2024 Bảng 4" },
  { id: "e7", source: "n8", target: "n7", predicate: "thuốc cắt cơn", weight: 0.94, evidence: "GINA 2024 Phác đồ Track 1" },
  { id: "e8", source: "n3", target: "n9", predicate: "thất bại chuyển tầng", weight: 0.88, evidence: "BTS/ICS Thất bại cai máy" },
  { id: "e9", source: "n4", target: "n1", predicate: "theo dõi khí máu", weight: 0.91, evidence: "Giáo trình Nội khoa ĐHYHN" },
  { id: "e10", source: "n10", target: "n1", predicate: "yếu tố thúc đẩy cấp", weight: 0.95, evidence: "GOLD 2024 Căn nguyên đợt cấp" },
  { id: "e11", source: "n10", target: "n11", predicate: "phân tầng độ nặng", weight: 0.97, evidence: "Hội Hô hấp VN 2020" },
  { id: "e12", source: "n12", target: "n1", predicate: "tiêu chuẩn chẩn đoán", weight: 0.99, evidence: "GOLD 2024 Bảng 1" },
];

const INITIAL_TRIPLETS: MedicalTriplet[] = [
  {
    id: "trip-001",
    code: "TRIP-RESP-001",
    subject: "Đợt cấp COPD có toan hô hấp (pH < 7.35, PaCO2 > 45mmHg)",
    subjectCode: "DIS-RESP-001",
    subjectType: "Bệnh lý / Tình trạng",
    predicate: "chỉ định đầu tay",
    predicateType: "indication",
    object: "Thông khí nhân tạo không xâm nhập (NIV/BiPAP)",
    objectCode: "TRT-RESP-012",
    objectType: "Can thiệp / Thủ thuật",
    confidence: 0.99,
    guidelineRef: "BTS/ICS Hypercapnic Respiratory Failure 2016/2023",
    sourceDocId: "DOC-HMU-001",
    lastVerified: "15/11/2026",
  },
  {
    id: "trip-002",
    code: "TRIP-RESP-002",
    subject: "Thông khí không xâm nhập (NIV)",
    subjectCode: "TRT-RESP-012",
    predicate: "chống chỉ định tuyệt đối",
    predicateType: "contraindication",
    object: "Ngừng thở, huyết động không ổn định hoặc bỏng mặt nặng",
    objectCode: "CRT-RESP-015",
    objectType: "Chống chỉ định",
    confidence: 0.98,
    guidelineRef: "BTS/ICS Guidelines Mục 4.1",
    sourceDocId: "DOC-HMU-001",
    lastVerified: "14/11/2026",
  },
  {
    id: "trip-003",
    code: "TRIP-RESP-003",
    subject: "Hen phế quản cơn cấp nặng",
    subjectCode: "DIS-RESP-003",
    predicate: "chẩn đoán xác định dựa vào",
    predicateType: "diagnosis",
    object: "Khó thở thì thở ra, ran rít ran ngáy, PEF < 50% dự đoán",
    objectCode: "SYM-RESP-022",
    objectType: "Triệu chứng & Thăm dò",
    confidence: 0.95,
    guidelineRef: "GINA 2024 & QĐ 1851/QĐ-BYT",
    sourceDocId: "DOC-HMU-004",
    lastVerified: "12/11/2026",
  },
  {
    id: "trip-004",
    code: "TRIP-RESP-004",
    subject: "Viêm phổi mắc phải cộng đồng (CAP) nặng",
    subjectCode: "DIS-RESP-007",
    predicate: "đánh giá mức độ nặng theo",
    predicateType: "criteria",
    object: "Thang điểm CURB-65 ≥ 3 điểm hoặc PSI nhóm IV - V",
    objectCode: "CRT-RESP-031",
    objectType: "Thang điểm / Tiêu chuẩn",
    confidence: 0.97,
    guidelineRef: "Hướng dẫn chẩn đoán và điều trị CAP - Hội Hô hấp VN 2020",
    sourceDocId: "DOC-HMU-007",
    lastVerified: "10/11/2026",
  },
  {
    id: "trip-005",
    code: "TRIP-RESP-005",
    subject: "Đợt cấp COPD nhập viện",
    subjectCode: "DIS-RESP-001",
    predicate: "chỉ định điều trị",
    predicateType: "indication",
    object: "Corticosteroid đường toàn thân (Prednisolone 40mg x 5 ngày)",
    objectCode: "TRT-RESP-019",
    objectType: "Dược lý lâm sàng",
    confidence: 0.96,
    guidelineRef: "GOLD 2024 Report & QĐ 3914/QĐ-BYT",
    sourceDocId: "DOC-HMU-002",
    lastVerified: "09/11/2026",
  },
  {
    id: "trip-006",
    code: "TRIP-RESP-006",
    subject: "Bệnh nhân suy hô hấp tăng CO2 được can thiệp NIV",
    subjectCode: "TRT-RESP-012",
    predicate: "theo dõi bắt buộc tại mốc",
    predicateType: "monitoring",
    object: "Khí máu động mạch (ABG) sau 1 - 2 giờ để đánh giá đáp ứng pH",
    objectCode: "INV-RESP-002",
    objectType: "Cận lâm sàng theo dõi",
    confidence: 0.99,
    guidelineRef: "BTS/ICS Guidelines Mục 6.3",
    sourceDocId: "DOC-HMU-001",
    lastVerified: "08/11/2026",
  },
  {
    id: "trip-007",
    code: "TRIP-RESP-007",
    subject: "NIV thất bại (pH tiếp tục giảm, PaCO2 tăng, tri giác xấu đi)",
    subjectCode: "TRT-RESP-012",
    predicate: "chỉ định khẩn cấp",
    predicateType: "indication",
    object: "Đặt ống nội khí quản và chuyển thở máy xâm nhập (ETI/IMV)",
    objectCode: "TRT-RESP-024",
    objectType: "Can thiệp cấp cứu",
    confidence: 0.98,
    guidelineRef: "Quy trình kỹ thuật ICU - Bệnh viện Bạch Mai",
    sourceDocId: "DOC-HMU-010",
    lastVerified: "05/11/2026",
  },
  {
    id: "trip-008",
    code: "TRIP-RESP-008",
    subject: "Bệnh nhân COPD giai đoạn ổn định nhóm E",
    subjectCode: "DIS-RESP-001",
    predicate: "phác đồ khởi đầu ưu tiên",
    predicateType: "indication",
    object: "Bộ đôi giãn phế quản tác dụng kéo dài LABA + LAMA",
    objectCode: "TRT-RESP-040",
    objectType: "Dược lý lâm sàng",
    confidence: 0.94,
    guidelineRef: "GOLD 2024 Chiến lược toàn cầu COPD",
    sourceDocId: "DOC-HMU-003",
    lastVerified: "01/11/2026",
  },
];

export function KnowledgeGraphManagement() {
  const [activeTab, setActiveTab] = useState<"visualizer" | "triplets" | "entities">("visualizer");
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterPredicate, setFilterPredicate] = useState("ALL");
  const [visibleCategories, setVisibleCategories] = useState<Record<string, boolean>>({
    disease: true,
    symptom: true,
    treatment: true,
    investigation: true,
    criterion: true,
  });

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [animateParticles, setAnimateParticles] = useState(true);

  const [formSubject, setFormSubject] = useState("");
  const [formPredicate, setFormPredicate] = useState("chỉ định đầu tay");
  const [formObject, setFormObject] = useState("");
  const [formGuideline, setFormGuideline] = useState("");

  const [triplets, setTriplets] = useState<MedicalTriplet[]>(INITIAL_TRIPLETS);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const nodesRef = useRef<GraphNode[]>([]);
  const edgesRef = useRef<GraphEdge[]>(INITIAL_EDGES);

  const transformRef = useRef({ x: 0, y: 0, scale: 1 });
  const isDraggingCanvasRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const draggedNodeRef = useRef<GraphNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    nodesRef.current = INITIAL_NODES_DATA.map((n) => ({
      ...n,
      vx: (Math.random() - 0.5) * 2,
      vy: (Math.random() - 0.5) * 2,
      radius: n.category === "disease" ? 28 : n.degree >= 6 ? 24 : 20,
    }));
    setSelectedNode(nodesRef.current[0]);
  }, []);

  const resetCamera = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    transformRef.current = {
      x: rect.width / 2 - 380,
      y: rect.height / 2 - 280,
      scale: 0.95,
    };
  }, []);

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

      const activeNodes = nodesRef.current.filter((n) => visibleCategories[n.category]);
      const activeNodeIds = new Set(activeNodes.map((n) => n.id));
      const activeEdges = edgesRef.current.filter(
        (e) => activeNodeIds.has(e.source) && activeNodeIds.has(e.target)
      );

      const centerX = 380;
      const centerY = 280;

      for (let i = 0; i < activeNodes.length; i++) {
        const nodeA = activeNodes[i];
        if (nodeA === draggedNodeRef.current) continue;

        const dcx = centerX - nodeA.x;
        const dcy = centerY - nodeA.y;
        nodeA.vx += dcx * 0.0004;
        nodeA.vy += dcy * 0.0004;

        for (let j = i + 1; j < activeNodes.length; j++) {
          const nodeB = activeNodes[j];
          const dx = nodeB.x - nodeA.x;
          const dy = nodeB.y - nodeA.y;
          const distSq = dx * dx + dy * dy || 1;
          const dist = Math.sqrt(distSq);

          if (dist < 320) {
            const force = (320 - dist) / (dist * 28);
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
        const targetDist = 160;
        const displacement = dist - targetDist;
        const springForce = displacement * 0.008;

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
        node.vx *= 0.86;
        node.vy *= 0.86;
        node.x += node.vx;
        node.y += node.vy;
      }

      ctx.save();
      ctx.translate(transformRef.current.x, transformRef.current.y);
      ctx.scale(transformRef.current.scale, transformRef.current.scale);

      particleTime += 0.012;

      for (let i = 0; i < activeEdges.length; i++) {
        const edge = activeEdges[i];
        const sourceNode = activeNodes.find((n) => n.id === edge.source);
        const targetNode = activeNodes.find((n) => n.id === edge.target);
        if (!sourceNode || !targetNode) continue;

        const isHighlighted =
          selectedNode && (selectedNode.id === sourceNode.id || selectedNode.id === targetNode.id);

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
        ctx.strokeStyle = isHighlighted ? "#0A3268" : "#94A3B8";
        ctx.lineWidth = isHighlighted ? 2.4 : 1.2;
        if (!isHighlighted) {
          ctx.setLineDash([4, 4]);
        } else {
          ctx.setLineDash([]);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        const arrowSize = isHighlighted ? 9 : 7;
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
        ctx.fillStyle = isHighlighted ? "#0A3268" : "#94A3B8";
        ctx.fill();

        if (animateParticles) {
          const particleProgress = ((particleTime + i * 0.22) % 1);
          const px = startX + (endX - startX) * particleProgress;
          const py = startY + (endY - startY) * particleProgress;

          ctx.beginPath();
          ctx.arc(px, py, isHighlighted ? 3.5 : 2.5, 0, Math.PI * 2);
          ctx.fillStyle = isHighlighted ? "#2563EB" : "#60A5FA";
          ctx.shadowColor = "#3B82F6";
          ctx.shadowBlur = 6;
          ctx.fill();
          ctx.shadowBlur = 0;
        }

        const midX = (startX + endX) / 2;
        const midY = (startY + endY) / 2;

        ctx.font = "bold 9px sans-serif";
        const textWidth = ctx.measureText(edge.predicate).width;
        const badgeW = textWidth + 14;
        const badgeH = 17;

        ctx.fillStyle = isHighlighted ? "#EFF6FF" : "#FFFFFF";
        ctx.strokeStyle = isHighlighted ? "#0A3268" : "#CBD5E1";
        ctx.lineWidth = isHighlighted ? 1.4 : 1;
        ctx.beginPath();
        ctx.roundRect(midX - badgeW / 2, midY - badgeH / 2, badgeW, badgeH, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isHighlighted ? "#0A3268" : "#475569";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(edge.predicate, midX, midY + 0.5);
      }

      for (const node of activeNodes) {
        const config = CATEGORY_CONFIG[node.category];
        const isSelected = selectedNode?.id === node.id;
        const isHovered = hoveredNode?.id === node.id;

        if (isSelected || isHovered) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 10, 0, Math.PI * 2);
          ctx.fillStyle = config.glow;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 5, 0, Math.PI * 2);
          ctx.strokeStyle = isSelected ? "#0A3268" : config.stroke;
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = config.fill;
        ctx.fill();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(node.degree), node.x, node.y + 0.5);

        ctx.font = "bold 10px sans-serif";
        const labelWidth = ctx.measureText(node.label).width;
        const pillW = labelWidth + 16;
        const pillH = 20;
        const pillY = node.y + node.radius + 6;

        ctx.fillStyle = isSelected ? "#FFFFFF" : "rgba(255, 255, 255, 0.95)";
        ctx.strokeStyle = isSelected ? "#0A3268" : "#CBD5E1";
        ctx.lineWidth = isSelected ? 1.6 : 1;
        ctx.beginPath();
        ctx.roundRect(node.x - pillW / 2, pillY, pillW, pillH, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isSelected ? "#0A3268" : "#0F172A";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(node.label, node.x, pillY + pillH / 2 + 0.5);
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
  }, [visibleCategories, selectedNode, hoveredNode, animateParticles]);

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
    const activeNodes = nodesRef.current.filter((n) => visibleCategories[n.category]);

    const hit = activeNodes.find((n) => {
      const dx = n.x - worldX;
      const dy = n.y - worldY;
      return dx * dx + dy * dy <= (n.radius + 6) * (n.radius + 6);
    });

    if (hit) {
      draggedNodeRef.current = hit;
      setSelectedNode(hit);
    } else {
      isDraggingCanvasRef.current = true;
      dragStartRef.current = { x: clientX - transformRef.current.x, y: clientY - transformRef.current.y };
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

    const activeNodes = nodesRef.current.filter((n) => visibleCategories[n.category]);
    const hit = activeNodes.find((n) => {
      const dx = n.x - worldX;
      const dy = n.y - worldY;
      return dx * dx + dy * dy <= (n.radius + 6) * (n.radius + 6);
    });

    setHoveredNode(hit || null);
  };

  const handleMouseUp = () => {
    draggedNodeRef.current = null;
    isDraggingCanvasRef.current = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newScale = Math.min(Math.max(transformRef.current.scale * zoomFactor, 0.4), 2.8);

    transformRef.current.x = mouseX - ((mouseX - transformRef.current.x) * newScale) / transformRef.current.scale;
    transformRef.current.y = mouseY - ((mouseY - transformRef.current.y) * newScale) / transformRef.current.scale;
    transformRef.current.scale = newScale;
  };

  const handleSyncVector = () => {
    setIsSyncing(true);
    setSyncSuccess(false);
    setTimeout(() => {
      setIsSyncing(false);
      setSyncSuccess(true);
      setTimeout(() => setSyncSuccess(false), 3000);
    }, 1200);
  };

  const handleCreateTriplet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formSubject || !formObject) return;

    const newTrip: MedicalTriplet = {
      id: `trip-${Date.now()}`,
      code: `TRIP-RESP-${String(triplets.length + 1).padStart(3, "0")}`,
      subject: formSubject.trim(),
      subjectCode: "ENT-NEW-01",
      subjectType: "Thực thể tùy biến",
      predicate: formPredicate,
      predicateType: "indication",
      object: formObject.trim(),
      objectCode: "ENT-NEW-02",
      objectType: "Can thiệp / Triệu chứng",
      confidence: 0.95,
      guidelineRef: formGuideline.trim() || "Tài liệu Y khoa HMU",
      sourceDocId: "DOC-HMU-001",
      lastVerified: "15/11/2026",
    };

    setTriplets([newTrip, ...triplets]);
    setIsAddModalOpen(false);
    setFormSubject("");
    setFormObject("");
    setFormGuideline("");
  };

  const handleDeleteTriplet = (id: string) => {
    setTriplets(triplets.filter((t) => t.id !== id));
  };

  const filteredTriplets = triplets.filter((trip) => {
    const matchSearch =
      trip.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
      trip.object.toLowerCase().includes(searchTerm.toLowerCase()) ||
      trip.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      trip.predicate.toLowerCase().includes(searchTerm.toLowerCase());
    const matchPred = filterPredicate === "ALL" || trip.predicateType === filterPredicate;
    return matchSearch && matchPred;
  });

  const getPredicateBadge = (type: MedicalTriplet["predicateType"]) => {
    switch (type) {
      case "indication":
        return <Badge className="rounded-none bg-emerald-50 text-emerald-700 border-emerald-200 font-medium">Chỉ định</Badge>;
      case "contraindication":
        return <Badge className="rounded-none bg-red-50 text-red-700 border-red-200 font-medium">Chống chỉ định</Badge>;
      case "diagnosis":
        return <Badge className="rounded-none bg-blue-50 text-[#0A3268] border-blue-200 font-medium">Chẩn đoán</Badge>;
      case "monitoring":
        return <Badge className="rounded-none bg-purple-50 text-purple-700 border-purple-200 font-medium">Theo dõi</Badge>;
      case "criteria":
        return <Badge className="rounded-none bg-amber-50 text-amber-700 border-amber-200 font-medium">Tiêu chuẩn</Badge>;
      default:
        return <Badge className="rounded-none bg-slate-50 text-slate-700 border-slate-200 font-medium">Quan hệ</Badge>;
    }
  };

  return (
    <TooltipProvider delay={100}>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <Network className="h-6 w-6 text-[#0A3268]" />
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Quản trị Đồ thị Tri thức (Medical Knowledge Graph)
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Bản thể học y khoa bán cấu trúc với mô phỏng vật lý lực (Force-Directed Graph Engine 60FPS), kết nối bộ ba quan hệ ngữ nghĩa S-P-O và vector hóa RAG
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={handleSyncVector}
              disabled={isSyncing}
              className="rounded-none border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold h-9 px-3 gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin text-[#0A3268]" : ""}`} />
              {isSyncing ? "Đang vector hóa..." : syncSuccess ? "Đã đồng bộ RAG" : "Đồng bộ RAG Vector"}
            </Button>
            <Button
              variant="outline"
              className="rounded-none border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold h-9 px-3 gap-1.5 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất OWL / JSON-LD
            </Button>
            <Button
              onClick={() => setIsAddModalOpen(true)}
              className="rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 px-4 gap-1.5 shadow-none cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm quan hệ Triplet
            </Button>
          </div>
        </div>

        {syncSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Đã đồng bộ 4,892 quan hệ ngữ nghĩa và 1,428 thực thể vào cơ sở dữ liệu đồ thị tri thức RAG vMedTAS thành công.</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 p-4 rounded-none shadow-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Thực thể y khoa</span>
              <Database className="h-4 w-4 text-[#0A3268]" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2">1,428</div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
              <span className="text-emerald-600 font-semibold">+68</span> thực thể cập nhật tuần này
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-4 rounded-none shadow-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Bộ ba quan hệ (Triplets)</span>
              <Share2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2">{triplets.length + 4884}</div>
            <div className="text-[11px] text-slate-500 mt-1">
              Độ tin cậy chuẩn lâm sàng ≥ 95%
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-4 rounded-none shadow-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Độ phủ khung năng lực</span>
              <ShieldCheck className="h-4 w-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2">96.4%</div>
            <div className="text-[11px] text-slate-500 mt-1">
              Ánh xạ 42 chuyên đề BSNT Nội khoa
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-4 rounded-none shadow-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">Nguồn Guidelines gốc</span>
              <BookOpen className="h-4 w-4 text-amber-600" />
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2">18</div>
            <div className="text-[11px] text-slate-500 mt-1">
              Liên kết Kho tài liệu tham chiếu
            </div>
          </div>
        </div>

        <div className={`bg-white border border-slate-200 rounded-none shadow-none ${isFullscreen ? "fixed inset-4 z-50 overflow-hidden flex flex-col shadow-2xl" : ""}`}>
          <div className="border-b border-slate-200 px-4 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("visualizer")}
                className={`px-4 py-3 text-xs font-bold border-b-2 cursor-pointer transition-colors ${
                  activeTab === "visualizer"
                    ? "border-[#0A3268] text-[#0A3268] bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Network className="h-3.5 w-3.5" />
                  Bản đồ Đồ thị Động (Force-Directed Graph)
                </div>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("triplets")}
                className={`px-4 py-3 text-xs font-bold border-b-2 cursor-pointer transition-colors ${
                  activeTab === "triplets"
                    ? "border-[#0A3268] text-[#0A3268] bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Share2 className="h-3.5 w-3.5" />
                  Bộ ba Quan hệ S-P-O ({filteredTriplets.length})
                </div>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("entities")}
                className={`px-4 py-3 text-xs font-bold border-b-2 cursor-pointer transition-colors ${
                  activeTab === "entities"
                    ? "border-[#0A3268] text-[#0A3268] bg-white"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5" />
                  Từ điển Thực thể (Entities Catalog)
                </div>
              </button>
            </div>

            {activeTab === "visualizer" && (
              <div className="flex items-center gap-1.5 py-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={reheatSimulation}
                  className="h-7 px-2.5 text-[11px] font-semibold rounded-none border-slate-200 text-slate-700 hover:text-[#0A3268] hover:bg-slate-50 gap-1 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Tự động căn chỉnh
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAnimateParticles(!animateParticles)}
                  className={`h-7 px-2 text-[11px] font-semibold rounded-none border-slate-200 gap-1 cursor-pointer ${
                    animateParticles ? "bg-blue-50 text-[#0A3268] border-blue-200" : "text-slate-600"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  Dòng năng lượng
                </Button>
                <div className="h-4 w-px bg-slate-200 mx-0.5" />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    transformRef.current.scale = Math.min(transformRef.current.scale * 1.2, 2.5);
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
                  onClick={resetCamera}
                  className="h-7 px-2 text-[11px] rounded-none border-slate-200 text-slate-600 hover:text-[#0A3268] cursor-pointer"
                >
                  Mặc định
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

          {activeTab === "visualizer" && (
            <div className={`p-4 grid grid-cols-1 lg:grid-cols-4 gap-4 ${isFullscreen ? "flex-1 overflow-hidden" : ""}`}>
              <div
                ref={containerRef}
                className={`lg:col-span-3 border border-slate-200 relative overflow-hidden bg-slate-900/5 ${
                  isFullscreen ? "h-full" : "h-[600px]"
                }`}
              >
                <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-1.5 max-w-xl">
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
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: cfg.fill }}
                        />
                        {cfg.label}
                      </button>
                    );
                  })}
                </div>

                <div className="absolute bottom-3 left-3 z-10 bg-white/90 backdrop-blur-xs border border-slate-200 px-3 py-1.5 text-[11px] text-slate-600 flex items-center gap-2">
                  <Move className="h-3 w-3 text-slate-400" />
                  <span>Kéo chuột để di chuyển canvas · Cuộn để thu phóng · Kéo thả các nốt để tương tác vật lý</span>
                </div>

                <canvas
                  ref={canvasRef}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onWheel={handleWheel}
                  className="w-full h-full cursor-grab active:cursor-grabbing block"
                />
              </div>

              <div className="border border-slate-200 bg-white p-4 flex flex-col justify-between overflow-y-auto max-h-[600px]">
                {selectedNode ? (
                  <div className="space-y-4">
                    <div className="pb-3 border-b border-slate-200">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-xs font-bold text-[#0A3268]">
                          {selectedNode.code}
                        </span>
                        <Badge
                          variant="outline"
                          className={`rounded-none text-[11px] font-bold ${CATEGORY_CONFIG[selectedNode.category].badge}`}
                        >
                          {CATEGORY_CONFIG[selectedNode.category].label}
                        </Badge>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 leading-tight">
                        {selectedNode.label}
                      </h3>
                      {selectedNode.icdCode && (
                        <div className="mt-1 text-xs text-slate-500 font-mono">
                          Mã ICD-10: <span className="font-semibold text-slate-700">{selectedNode.icdCode}</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Định nghĩa lâm sàng
                      </h4>
                      <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-2.5 border border-slate-200">
                        {selectedNode.description}
                      </p>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Nguồn Guideline thẩm định
                      </h4>
                      <div className="flex items-center gap-1.5 text-xs text-slate-800 font-medium bg-blue-50/50 p-2 border border-blue-100">
                        <BookOpen className="h-3.5 w-3.5 text-[#0A3268] shrink-0" />
                        <span>{selectedNode.guidelineSource}</span>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Bộ ba quan hệ trực tiếp ({edgesRef.current.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id).length})
                      </h4>
                      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                        {edgesRef.current
                          .filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
                          .map((edge) => {
                            const otherNodeId = edge.source === selectedNode.id ? edge.target : edge.source;
                            const otherNode = nodesRef.current.find((n) => n.id === otherNodeId);
                            const isSource = edge.source === selectedNode.id;

                            return (
                              <div
                                key={edge.id}
                                className="text-xs p-2 bg-white border border-slate-200 flex flex-col gap-1 hover:border-[#0A3268] transition-colors"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-slate-700">
                                    {isSource ? `→ ${edge.predicate}` : `← ${edge.predicate}`}
                                  </span>
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    {(edge.weight * 100).toFixed(0)}% tin cậy
                                  </span>
                                </div>
                                <span className="font-bold text-[#0A3268]">
                                  {otherNode?.label || "Thực thể"}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    Bấm chọn một nút trên đồ thị để kiểm tra chi tiết bản thể học
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 mt-4">
                  <Button
                    onClick={() => setActiveTab("triplets")}
                    className="w-full rounded-none bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold h-9 gap-1.5 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Xem tất cả quan hệ dạng bảng
                  </Button>
                </div>
              </div>
            </div>
          )}

          {activeTab === "triplets" && (
            <div className="p-4 space-y-4">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="relative w-full sm:w-96">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="Tìm kiếm theo chủ thể, đối tượng, quan hệ..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 h-9 text-xs rounded-none border-slate-200 focus-visible:ring-[#0A3268]"
                  />
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="flex items-center gap-1.5 text-xs text-slate-600">
                    <Filter className="h-3.5 w-3.5 text-slate-500" />
                    <span className="font-medium">Loại quan hệ:</span>
                  </div>
                  <select
                    value={filterPredicate}
                    onChange={(e) => setFilterPredicate(e.target.value)}
                    className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-none text-slate-800 focus:outline-none focus:border-[#0A3268] cursor-pointer"
                  >
                    <option value="ALL">Tất cả quan hệ</option>
                    <option value="indication">Chỉ định</option>
                    <option value="contraindication">Chống chỉ định</option>
                    <option value="diagnosis">Chẩn đoán</option>
                    <option value="monitoring">Theo dõi</option>
                    <option value="criteria">Tiêu chuẩn</option>
                  </select>
                </div>
              </div>

              <div className="border border-slate-200 overflow-x-auto">
                <Table>
                  <colgroup>
                    <col style={{ width: "4%" }} />
                    <col style={{ width: "12%" }} />
                    <col style={{ width: "24%" }} />
                    <col style={{ width: "14%" }} />
                    <col style={{ width: "24%" }} />
                    <col style={{ width: "14%" }} />
                    <col style={{ width: "8%" }} />
                  </colgroup>
                  <TableHeader className="bg-slate-50">
                    <TableRow className="border-b border-slate-200">
                      <TableHead className="font-bold text-slate-700 text-xs text-center py-2.5 px-2">STT</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">MÃ TRIPLET</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">CHỦ THỂ (SUBJECT)</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3 text-center">VỊ TỪ (PREDICATE)</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">ĐỐI TƯỢNG (OBJECT)</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">GUIDELINE THAM CHIẾU</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs text-center py-2.5 px-2">THAO TÁC</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    {filteredTriplets.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-xs text-slate-500">
                          Không tìm thấy bộ ba quan hệ ngữ nghĩa phù hợp
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredTriplets.map((trip, idx) => (
                        <TableRow key={trip.id} className="hover:bg-slate-50/80 transition-colors">
                          <TableCell className="text-center font-medium text-xs text-slate-500 py-3 px-2 align-middle">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="font-mono text-xs font-bold text-[#0A3268] py-3 px-3 align-middle">
                            {trip.code}
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-slate-900 py-3 px-3 align-middle">
                            <div>{trip.subject}</div>
                            <span className="text-[10px] text-slate-500 font-mono font-normal">
                              {trip.subjectCode} · {trip.subjectType}
                            </span>
                          </TableCell>
                          <TableCell className="text-center py-3 px-3 align-middle">
                            <div className="flex flex-col items-center gap-1">
                              {getPredicateBadge(trip.predicateType)}
                              <span className="text-[11px] font-bold text-slate-700">
                                {trip.predicate}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-semibold text-slate-900 py-3 px-3 align-middle">
                            <div>{trip.object}</div>
                            <span className="text-[10px] text-slate-500 font-mono font-normal">
                              {trip.objectCode} · {trip.objectType}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs text-slate-600 py-3 px-3 align-middle">
                            <div className="flex items-center gap-1">
                              <BookOpen className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="line-clamp-2">{trip.guidelineRef}</span>
                            </div>
                            <span className="text-[10px] text-emerald-600 font-medium">
                              Độ tin cậy: {(trip.confidence * 100).toFixed(0)}%
                            </span>
                          </TableCell>
                          <TableCell className="text-center py-3 px-2 align-middle">
                            <div className="flex items-center justify-center gap-0.5">
                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                    </Button>
                                  }
                                />
                                <TooltipContent side="top" className="rounded-none text-xs bg-slate-900 text-white">
                                  Xem chi tiết quan hệ
                                </TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </Button>
                                  }
                                />
                                <TooltipContent side="top" className="rounded-none text-xs bg-slate-900 text-white">
                                  Chỉnh sửa
                                </TooltipContent>
                              </Tooltip>

                              <Tooltip>
                                <TooltipTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => handleDeleteTriplet(trip.id)}
                                      className="h-8 w-8 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-none cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  }
                                />
                                <TooltipContent side="top" className="rounded-none text-xs bg-slate-900 text-white">
                                  Xóa quan hệ
                                </TooltipContent>
                              </Tooltip>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-2">
                <span>
                  Hiển thị <span className="font-semibold text-slate-700">{filteredTriplets.length}</span> trên tổng số{" "}
                  <span className="font-semibold text-slate-700">{triplets.length}</span> bộ ba quan hệ
                </span>
                <span className="font-medium text-slate-600">Đã chuẩn hóa định dạng OWL 2.0 Web Ontology</span>
              </div>
            </div>
          )}

          {activeTab === "entities" && (
            <div className="p-4 space-y-4">
              <div className="border border-slate-200 overflow-x-auto">
                <Table>
                  <colgroup>
                    <col style={{ width: "5%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "25%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "10%" }} />
                    <col style={{ width: "20%" }} />
                    <col style={{ width: "10%" }} />
                  </colgroup>
                  <TableHeader className="bg-slate-50">
                    <TableRow className="border-b border-slate-200">
                      <TableHead className="font-bold text-slate-700 text-xs text-center py-2.5 px-2">STT</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">MÃ THỰC THỂ</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">TÊN THỰC THỂ Y KHOA</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3 text-center">PHÂN LOẠI</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3 text-center">BẬC KẾT NỐI</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs py-2.5 px-3">TÀI LIỆU GUIDELINE</TableHead>
                      <TableHead className="font-bold text-slate-700 text-xs text-center py-2.5 px-2">THAO TÁC</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    {nodesRef.current.map((node, idx) => (
                      <TableRow key={node.id} className="hover:bg-slate-50/80 transition-colors">
                        <TableCell className="text-center font-medium text-xs text-slate-500 py-3 px-2 align-middle">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-bold text-[#0A3268] py-3 px-3 align-middle">
                          {node.code}
                        </TableCell>
                        <TableCell className="text-xs font-semibold text-slate-900 py-3 px-3 align-middle">
                          <div>{node.label}</div>
                          {node.icdCode && (
                            <span className="text-[10px] text-slate-500 font-mono">
                              ICD-10: {node.icdCode}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-center py-3 px-3 align-middle">
                          <Badge
                            variant="outline"
                            className={`rounded-none text-[11px] font-bold ${CATEGORY_CONFIG[node.category].badge}`}
                          >
                            {CATEGORY_CONFIG[node.category].label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-bold text-xs text-slate-700 py-3 px-3 align-middle">
                          {node.degree} liên kết
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 py-3 px-3 align-middle">
                          {node.guidelineSource}
                        </TableCell>
                        <TableCell className="text-center py-3 px-2 align-middle">
                          <div className="flex items-center justify-center gap-0.5">
                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                      setSelectedNode(node);
                                      setActiveTab("visualizer");
                                    }}
                                    className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </Button>
                                }
                              />
                              <TooltipContent side="top" className="rounded-none text-xs bg-slate-900 text-white">
                                Xem trên đồ thị
                              </TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger
                                render={
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer"
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </Button>
                                }
                              />
                              <TooltipContent side="top" className="rounded-none text-xs bg-slate-900 text-white">
                                Chỉnh sửa thực thể
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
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
                    Thêm Bộ ba Quan hệ Ngữ nghĩa (Triplet S-P-O)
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
                    Chủ thể (Subject) *
                  </label>
                  <Input
                    required
                    value={formSubject}
                    onChange={(e) => setFormSubject(e.target.value)}
                    placeholder="VD: Đợt cấp COPD có toan hô hấp..."
                    className="rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Vị từ / Quan hệ (Predicate) *
                  </label>
                  <select
                    value={formPredicate}
                    onChange={(e) => setFormPredicate(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-none text-slate-800 focus:outline-none focus:border-[#0A3268]"
                  >
                    <option value="chỉ định đầu tay">chỉ định đầu tay (indication)</option>
                    <option value="chống chỉ định tuyệt đối">chống chỉ định tuyệt đối (contraindication)</option>
                    <option value="chẩn đoán xác định dựa vào">chẩn đoán xác định dựa vào (diagnosis)</option>
                    <option value="theo dõi bắt buộc tại mốc">theo dõi bắt buộc tại mốc (monitoring)</option>
                    <option value="tiêu chuẩn vàng">tiêu chuẩn vàng (criteria)</option>
                    <option value="dẫn đến biến chứng">dẫn đến biến chứng (manifestation)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Đối tượng (Object) *
                  </label>
                  <Input
                    required
                    value={formObject}
                    onChange={(e) => setFormObject(e.target.value)}
                    placeholder="VD: Thông khí nhân tạo không xâm nhập (NIV)..."
                    className="rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tài liệu Hướng dẫn Tham chiếu
                  </label>
                  <Input
                    value={formGuideline}
                    onChange={(e) => setFormGuideline(e.target.value)}
                    placeholder="VD: BTS/ICS Guidelines 2023..."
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
                    Lưu quan hệ Triplet
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}
