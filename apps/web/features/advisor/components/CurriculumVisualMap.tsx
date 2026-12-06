"use client";

import React, { useState, useMemo, useRef, useCallback, useEffect } from "react";
import {
  LongTermCurriculumPathResponse,
  TopicInCurriculum,
  CourseInCurriculum,
} from "../types/advisor.types";
import {
  CheckCircle2,
  Lock,
  BookOpen,
  GraduationCap,
  FileCheck,
  Stethoscope,
  MessageSquareQuote,
  ShieldAlert,
  ZoomIn,
  ZoomOut,
  Maximize2,
  X,
  Map as MapIcon,
  List,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";

interface CurriculumVisualMapProps {
  roadmap: LongTermCurriculumPathResponse | null;
  loading: boolean;
  recommendedPaths?: Array<{
    content?: {
      topic_codes?: string[];
      weak_competency?: { competency_code?: string };
      [key: string]: unknown;
    } | null;
  }>;
  onGoToLearningPath?: () => void;
}

interface CanvasNode {
  code: string;
  topic: TopicInCurriculum;
  course: CourseInCurriculum;
  x: number;
  y: number;
  state: "completed" | "current" | "ready" | "locked";
}

interface CanvasEdge {
  id: string;
  from: CanvasNode;
  to: CanvasNode;
  active: boolean;
}

interface LaneHeader {
  key: string;
  round: number;
  name: string;
  completed: number;
  total: number;
  x: number;
  y: number;
}

const NODE_W = 230;
const NODE_H = 78;
const COL_GAP = 56;
const ROW_GAP = 48;
const LANE_GAP = 56;
const LANE_HEADER_H = 38;
const MAX_COLS = 5;
const PAD_X = 48;
const PAD_Y = 76;

export function CurriculumVisualMap({
  roadmap,
  loading,
  recommendedPaths = [],
}: CurriculumVisualMapProps) {
  const [viewMode, setViewMode] = useState<"canvas" | "list">("canvas");
  const [scale, setScale] = useState(0.85);
  const [pan, setPan] = useState({ x: 24, y: 20 });
  const [isPanning, setIsPanning] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(scale);
  const panRef = useRef(pan);
  scaleRef.current = scale;
  panRef.current = pan;
  const dragStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [selectedNode, setSelectedNode] = useState<CanvasNode | null>(null);
  const [collapsedCourses, setCollapsedCourses] = useState<Record<string, boolean>>({});
  const [expandedTopicCode, setExpandedTopicCode] = useState<string | null>(null);

  const { currentTopicCode, overallStats, nodes, edges, lanes, canvasSize } = useMemo(() => {
    if (!roadmap?.courses) {
      return {
        currentTopicCode: null,
        overallStats: { total: 0, completed: 0, ready: 0, locked: 0, pct: 0 },
        nodes: [] as CanvasNode[],
        edges: [] as CanvasEdge[],
        lanes: [] as LaneHeader[],
        canvasSize: { w: 1200, h: 700 },
      };
    }

    const recTopicCodes = new Set<string>();
    const recCompCodes = new Set<string>();
    for (const step of recommendedPaths || []) {
      const tCodes = step.content?.topic_codes;
      if (Array.isArray(tCodes)) {
        tCodes.forEach((c) => {
          if (typeof c === "string") recTopicCodes.add(c);
        });
      }
      const cCode = step.content?.weak_competency?.competency_code;
      if (typeof cCode === "string" && cCode) {
        recCompCodes.add(cCode);
      }
    }

    let matchedByRec: string | null = null;
    let fallbackCode: string | null = null;
    let totalTopics = 0;
    let completedTopics = 0;
    let readyTopics = 0;
    let lockedTopics = 0;

    for (const c of roadmap.courses) {
      for (const t of c.topics) {
        totalTopics++;
        if (t.is_mastered) completedTopics++;
        else if (t.is_locked) lockedTopics++;
        else readyTopics++;

        if (!matchedByRec && !t.is_mastered && !t.is_locked) {
          const matchesTopic = recTopicCodes.has(t.code);
          const matchesComp = (t.competency_codes || []).some((code) => recCompCodes.has(code));
          if (matchesTopic || matchesComp) {
            matchedByRec = t.code;
          }
        }
        if (!fallbackCode && (t.is_in_progress || (!t.is_mastered && !t.is_locked))) {
          fallbackCode = t.code;
        }
      }
    }

    let currentCode = matchedByRec || fallbackCode;
    if (!currentCode && roadmap.courses[0]?.topics[0]) {
      currentCode = roadmap.courses[0].topics[0].code;
    }

    const nodeList: CanvasNode[] = [];
    const nodeMap = new Map<string, CanvasNode>();
    const laneList: LaneHeader[] = [];
    let cursorY = PAD_Y;
    let maxX = 1100;

    roadmap.courses.forEach((course, cIdx) => {
      if (!course.topics || course.topics.length === 0) return;

      const cCompleted = course.topics.filter((t) => t.is_mastered).length;
      laneList.push({
        key: `lane-${cIdx}`,
        round: course.round,
        name: course.name,
        completed: cCompleted,
        total: course.topics.length,
        x: PAD_X,
        y: cursorY,
      });

      const laneTopY = cursorY + LANE_HEADER_H;
      const rows = Math.ceil(course.topics.length / MAX_COLS);

      course.topics.forEach((t, tIdx) => {
        const row = Math.floor(tIdx / MAX_COLS);
        const col = tIdx % MAX_COLS;
        const x = PAD_X + col * (NODE_W + COL_GAP);
        const y = laneTopY + row * (NODE_H + ROW_GAP);

        const state: CanvasNode["state"] =
          t.code === currentCode
            ? "current"
            : t.is_mastered
            ? "completed"
            : t.is_locked
            ? "locked"
            : "ready";

        const node: CanvasNode = { code: t.code, topic: t, course, x, y, state };
        nodeList.push(node);
        nodeMap.set(t.code, node);
        maxX = Math.max(maxX, x + NODE_W + PAD_X);
      });

      cursorY = laneTopY + rows * NODE_H + Math.max(0, rows - 1) * ROW_GAP + LANE_GAP;
    });

    const edgeList: CanvasEdge[] = [];
    for (const node of nodeList) {
      const prereqs = node.topic.prerequisite_codes || [];
      for (const pCode of prereqs) {
        const fromNode = nodeMap.get(pCode);
        if (fromNode) {
          edgeList.push({
            id: `${fromNode.code}->${node.code}`,
            from: fromNode,
            to: node,
            active: fromNode.state === "completed",
          });
        }
      }
    }

    const pct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;
    return {
      currentTopicCode: currentCode,
      overallStats: {
        total: totalTopics,
        completed: completedTopics,
        ready: readyTopics,
        locked: lockedTopics,
        pct,
      },
      nodes: nodeList,
      edges: edgeList,
      lanes: laneList,
      canvasSize: { w: maxX, h: Math.max(600, cursorY + 40) },
    };
  }, [roadmap, recommendedPaths]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).closest("[data-canvas-node]")) return;
      setIsPanning(true);
      dragStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [pan]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isPanning) return;
      setPan({
        x: dragStart.current.panX + (e.clientX - dragStart.current.x),
        y: dragStart.current.panY + (e.clientY - dragStart.current.y),
      });
    },
    [isPanning]
  );

  const handlePointerUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || viewMode !== "canvas") return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const prevScale = scaleRef.current;
      const prevPan = panRef.current;
      const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
      const nextScale = Math.min(1.8, Math.max(0.35, Number((prevScale * zoomFactor).toFixed(3))));
      if (nextScale === prevScale) return;

      const ratio = nextScale / prevScale;
      const nextPanX = mouseX - (mouseX - prevPan.x) * ratio;
      const nextPanY = mouseY - (mouseY - prevPan.y) * ratio;

      setScale(nextScale);
      setPan({ x: nextPanX, y: nextPanY });
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [viewMode]);

  const handleZoomIn = () => setScale((s) => Math.min(1.8, Number((s + 0.12).toFixed(2))));
  const handleZoomOut = () => setScale((s) => Math.max(0.35, Number((s - 0.12).toFixed(2))));
  const handleResetView = () => {
    setScale(0.85);
    setPan({ x: 24, y: 20 });
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-3 text-center h-full">
        <div className="w-8 h-8 border-2 border-blue-200 border-t-[#0A3268] rounded-full animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Đang tải lộ trình học tập...</p>
      </div>
    );
  }

  if (!roadmap || !roadmap.courses || roadmap.courses.length === 0) {
    return (
      <div className="p-8 text-center border border-dashed border-slate-200 m-4 space-y-2">
        <GraduationCap className="w-8 h-8 text-slate-300 mx-auto" />
        <p className="text-xs font-semibold text-slate-700">Chưa có dữ liệu lộ trình tổng quan</p>
        <p className="text-[11px] text-slate-400">Lộ trình sẽ hiển thị khi bạn được phân bổ chuyên khoa đào tạo.</p>
      </div>
    );
  }

  if (viewMode === "list") {
    return (
      <div className="w-full bg-slate-50/40 p-4 sm:p-6 space-y-5">
        <div className="bg-white border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#0A3268] bg-blue-50 border border-blue-200 px-2 py-0.5">
                {roadmap.curriculum_code}
              </span>
              <h3 className="text-base font-extrabold text-slate-900 truncate">{roadmap.curriculum_name}</h3>
            </div>
            <p className="text-xs text-slate-500">
              Đã hoàn thành {overallStats.completed}/{overallStats.total} chuyên đề ({overallStats.pct}%)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setViewMode("canvas")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A3268] text-white text-xs font-bold cursor-pointer hover:bg-[#104382]"
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>Xem bản đồ Canvas</span>
          </button>
        </div>

        <div className="space-y-4">
          {roadmap.courses.map((course, cIdx) => {
            const key = `c-${cIdx}`;
            const isCollapsed = collapsedCourses[key];
            const cCompleted = course.topics.filter((t) => t.is_mastered).length;
            return (
              <div key={key} className="bg-white border border-slate-200">
                <div
                  onClick={() => setCollapsedCourses((p) => ({ ...p, [key]: !p[key] }))}
                  className="px-5 py-3.5 flex items-center justify-between cursor-pointer bg-slate-50 border-b border-slate-200"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isCollapsed ? <ChevronRight className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                    <span className="font-mono text-[11px] font-bold text-[#0A3268] bg-blue-50 border border-blue-200 px-2 py-0.5 shrink-0">
                      HỌC PHẦN {course.round}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 truncate">{course.name}</h4>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 shrink-0">
                    {cCompleted}/{course.topics.length}
                  </span>
                </div>
                {!isCollapsed && (
                  <div className="divide-y divide-slate-100">
                    {course.topics.map((topic) => {
                      const isCurrent = topic.code === currentTopicCode;
                      const isExpanded = expandedTopicCode === topic.code;
                      return (
                        <div key={topic.code}>
                          <div
                            onClick={() => setExpandedTopicCode((p) => (p === topic.code ? null : topic.code))}
                            className={`px-5 py-3.5 flex items-center justify-between gap-3 cursor-pointer ${
                              isCurrent ? "bg-amber-50/50" : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[11px] text-slate-400">{topic.code}</span>
                                <span className="text-sm font-bold text-slate-900 truncate">{topic.name}</span>
                              </div>
                            </div>
                            {isCurrent && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold text-amber-900 bg-amber-100 border border-amber-300 shrink-0">
                                <BookOpen className="w-3.5 h-3.5" />
                                Bạn cần học
                              </span>
                            )}
                          </div>
                          {isExpanded && (
                            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <Link href="/danh-gia" className="p-3 bg-white border border-slate-200 hover:border-blue-500 flex items-center gap-2.5">
                                <FileCheck className="w-4 h-4 text-blue-700" />
                                <span className="text-xs font-bold text-slate-800">Trắc nghiệm lý thuyết</span>
                              </Link>
                              <Link href="/danh-gia" className="p-3 bg-white border border-slate-200 hover:border-teal-500 flex items-center gap-2.5">
                                <Stethoscope className="w-4 h-4 text-teal-700" />
                                <span className="text-xs font-bold text-slate-800">Khám lâm sàng ảo</span>
                              </Link>
                              <Link href="/danh-gia" className="p-3 bg-white border border-slate-200 hover:border-indigo-500 flex items-center gap-2.5">
                                <MessageSquareQuote className="w-4 h-4 text-indigo-700" />
                                <span className="text-xs font-bold text-slate-800">Biện luận ca bệnh</span>
                              </Link>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[620px] overflow-hidden bg-[#F8FAFC] select-none">
      {/* Dot Grid Background */}
      <div
        className="absolute inset-0 pointer-events-none opacity-60"
        style={{
          backgroundImage: "radial-gradient(#CBD5E1 1.25px, transparent 1.25px)",
          backgroundSize: "24px 24px",
        }}
      />

      {/* Top Floating Legend Bar */}
      <div className="absolute top-3 left-3 right-16 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-white/95 backdrop-blur-xs border border-slate-200 shadow-sm rounded-xl px-3.5 py-2 flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span>Hoàn thành {overallStats.completed}/{overallStats.total}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span>Bạn cần học</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            <span>Sẵn sàng {overallStats.ready}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-500">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
            <span>Đang khóa {overallStats.locked}</span>
          </div>
        </div>
      </div>

      {/* Right Floating Zoom Controls */}
      <div className="absolute top-3 right-3 z-20 bg-white/95 backdrop-blur-xs border border-slate-200 shadow-sm rounded-xl p-1 flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={handleZoomIn}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
          title="Phóng to"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <span className="text-[10px] font-bold text-slate-500 font-mono">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={handleZoomOut}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
          title="Thu nhỏ"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <div className="w-5 h-px bg-slate-200 my-0.5" />
        <button
          type="button"
          onClick={handleResetView}
          className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
          title="Đặt lại góc nhìn"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Interactive Pan/Zoom Canvas */}
      <div
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`w-full h-full overflow-hidden touch-none ${isPanning ? "cursor-grabbing" : "cursor-grab"}`}
      >
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
            transformOrigin: "0 0",
            width: canvasSize.w,
            height: canvasSize.h,
            willChange: "transform",
          }}
          className="relative"
        >
          {/* SVG Edges Layer */}
          <svg
            width={canvasSize.w}
            height={canvasSize.h}
            className="absolute inset-0 pointer-events-none overflow-visible"
          >
            <defs>
              <marker
                id="arrow-slate"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#CBD5E1" />
              </marker>
              <marker
                id="arrow-active"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#10B981" />
              </marker>
            </defs>

            {edges.map((edge) => {
              const sameRow = Math.abs(edge.from.y - edge.to.y) < 10;
              let d = "";
              if (sameRow && edge.to.x > edge.from.x) {
                const x1 = edge.from.x + NODE_W;
                const y1 = edge.from.y + NODE_H / 2;
                const x2 = edge.to.x;
                const y2 = edge.to.y + NODE_H / 2;
                const cx = (x1 + x2) / 2;
                d = `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
              } else {
                const x1 = edge.from.x + NODE_W / 2;
                const y1 = edge.from.y + NODE_H;
                const x2 = edge.to.x + NODE_W / 2;
                const y2 = edge.to.y;
                const midY = y1 + (y2 - y1) / 2;
                const dir = x2 < x1 ? -1 : 1;
                const r = Math.min(16, Math.abs(x2 - x1) / 2, Math.abs(midY - y1));
                d = `M ${x1} ${y1} L ${x1} ${midY - r} Q ${x1} ${midY}, ${x1 + dir * r} ${midY} L ${x2 - dir * r} ${midY} Q ${x2} ${midY}, ${x2} ${midY + r} L ${x2} ${y2}`;
              }

              return (
                <path
                  key={edge.id}
                  d={d}
                  fill="none"
                  stroke={edge.active ? "#10B981" : "#CBD5E1"}
                  strokeWidth={edge.active ? 2 : 1.5}
                  strokeDasharray={edge.active ? undefined : "4 3"}
                  markerEnd={edge.active ? "url(#arrow-active)" : "url(#arrow-slate)"}
                />
              );
            })}
          </svg>

          {/* Lane Headers */}
          {lanes.map((lane) => (
            <div
              key={lane.key}
              style={{ left: lane.x, top: lane.y }}
              className="absolute flex items-center gap-2 pointer-events-none"
            >
              <span className="px-2 py-0.5 rounded-md bg-blue-100/90 text-[#0A3268] font-mono text-[10px] font-extrabold uppercase tracking-wider">
                HỌC PHẦN {lane.round}
              </span>
              <span className="text-xs font-extrabold text-slate-800 whitespace-nowrap">
                {lane.name}
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                ({lane.completed}/{lane.total})
              </span>
            </div>
          ))}

          {/* Topic Nodes */}
          {nodes.map((node) => {
            const isSelected = selectedNode?.code === node.code;
            const borderClass =
              node.state === "completed"
                ? "border-emerald-400 bg-white hover:border-emerald-500"
                : node.state === "current"
                ? "border-amber-400 ring-2 ring-amber-200/80 bg-amber-50/40"
                : node.state === "ready"
                ? "border-blue-300 bg-white hover:border-blue-500"
                : "border-slate-200 bg-slate-50/90 hover:border-slate-300";

            return (
              <div
                key={node.code}
                data-canvas-node="true"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNode(node);
                }}
                style={{
                  left: node.x,
                  top: node.y,
                  width: NODE_W,
                  minHeight: NODE_H,
                }}
                className={`absolute rounded-xl border p-3 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${borderClass} ${
                  isSelected ? "ring-2 ring-[#0A3268] shadow-md" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h5
                    className={`text-xs font-bold leading-snug line-clamp-2 ${
                      node.state === "locked" ? "text-slate-500" : "text-slate-900"
                    }`}
                  >
                    {node.topic.name}
                  </h5>
                  <div className="shrink-0 mt-0.5">
                    {node.state === "completed" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : node.state === "current" ? (
                      <BookOpen className="w-4 h-4 text-amber-600" />
                    ) : node.state === "locked" ? (
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <span className="inline-block w-2.5 h-2.5 rounded-full bg-blue-500" />
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="font-mono text-[10px] text-slate-400 font-semibold">
                    {node.code}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                      node.state === "completed"
                        ? "bg-emerald-50 text-emerald-700"
                        : node.state === "current"
                        ? "bg-amber-100 text-amber-800"
                        : node.state === "ready"
                        ? "bg-blue-50 text-blue-700"
                        : "bg-slate-200/70 text-slate-500"
                    }`}
                  >
                    {node.state === "completed"
                      ? "Hoàn thành"
                      : node.state === "current"
                      ? "Bạn cần học"
                      : node.state === "ready"
                      ? "Sẵn sàng học"
                      : "Đang khóa"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Node Detail Drawer */}
      {selectedNode && (
        <div className="absolute top-3 bottom-3 right-3 z-30 w-80 sm:w-96 bg-white border border-slate-200 shadow-2xl rounded-xl flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-bold text-[#0A3268] bg-blue-50 border border-blue-200 px-2 py-0.5">
                  {selectedNode.code}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  Học phần {selectedNode.course.round}
                </span>
              </div>
              <h4 className="text-sm font-extrabold text-slate-900 leading-snug">
                {selectedNode.topic.name}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {selectedNode.topic.prerequisite_names && selectedNode.topic.prerequisite_names.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-950 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <ShieldAlert className="w-4 h-4 text-amber-700" />
                  <span>Học trước:</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {selectedNode.topic.prerequisite_names.map((name, i) => (
                    <li key={i}>{name}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <span className="font-extrabold text-slate-700 text-[11px] uppercase tracking-wider block">
                Bài kiểm tra & Ca lâm sàng
              </span>

              <Link
                href="/danh-gia"
                className="p-3 bg-white border border-slate-200 hover:border-blue-500 rounded-lg transition-all flex items-center gap-3 group"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                  <FileCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 group-hover:text-blue-700">
                    Trắc nghiệm lý thuyết
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {(selectedNode.topic.theory_tests?.length || 0) > 0
                      ? `${selectedNode.topic.theory_tests?.length} bài thi sẵn sàng`
                      : "Lượng giá kiến thức nền"}
                  </div>
                </div>
              </Link>

              <Link
                href="/danh-gia"
                className="p-3 bg-white border border-slate-200 hover:border-teal-500 rounded-lg transition-all flex items-center gap-3 group"
              >
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                  <Stethoscope className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 group-hover:text-teal-700">
                    Khám lâm sàng ảo (Mini-CEX)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {(selectedNode.topic.minicex_cases?.length || 0) > 0
                      ? `${selectedNode.topic.minicex_cases?.length} ca Mini-CEX`
                      : "Hỏi bệnh & thăm khám"}
                  </div>
                </div>
              </Link>

              <Link
                href="/danh-gia"
                className="p-3 bg-white border border-slate-200 hover:border-indigo-500 rounded-lg transition-all flex items-center gap-3 group"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                  <MessageSquareQuote className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 group-hover:text-indigo-700">
                    Biện luận ca bệnh (CbD)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {(selectedNode.topic.cbd_cases?.length || 0) > 0
                      ? `${selectedNode.topic.cbd_cases?.length} bộ ca bệnh CbD`
                      : "Vấn đáp chẩn đoán"}
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
