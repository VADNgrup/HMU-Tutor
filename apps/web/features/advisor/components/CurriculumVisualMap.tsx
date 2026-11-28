"use client";

import { useMemo, useState, useRef, useCallback, useEffect } from "react";
import {
  LongTermCurriculumPathResponse,
  TopicInCurriculum,
  CourseInCurriculum,
} from "../types/advisor.types";
import {
  CheckCircle2,
  Lock,
  Compass,
  Flame,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  Sparkles,
  GraduationCap,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface CurriculumVisualMapProps {
  roadmap: LongTermCurriculumPathResponse | null;
  loading: boolean;
  onGoToLearningPath?: () => void;
}

interface MapNode {
  id: string;
  topic: TopicInCurriculum;
  course: CourseInCurriculum;
  courseIdx: number;
  colIdx: number;
  rowIdx: number;
  x: number;
  y: number;
  state: "completed" | "current" | "locked";
  scorePercent: number;
}

interface MapEdge {
  from: string;
  to: string;
  state: "completed" | "current" | "locked";
}

const NODE_W = 270;
const NODE_H = 105;
const COL_GAP = 70;
const ROW_GAP = 35;
const COURSE_GAP = 90;

export function CurriculumVisualMap({
  roadmap,
  loading,
  onGoToLearningPath,
}: CurriculumVisualMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 50, y: 60 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });

  const [selectedNode, setSelectedNode] = useState<MapNode | null>(null);

  // Layout tính toán tọa độ (x, y) cho từng chuyên đề
  const { nodes, edges, chapters, currentNode } = useMemo(() => {
    if (!roadmap?.courses) return { nodes: [], edges: [], chapters: [], currentNode: null };

    const nodeList: MapNode[] = [];
    const edgeList: MapEdge[] = [];
    const chapterList: Array<{ name: string; round: number; x: number; y: number }> = [];

    // Tìm chuyên đề đang học dở đầu tiên, nếu không có lấy chuyên đề chưa hoàn thành đầu tiên
    let foundCurrentCode: string | null = null;
    for (const c of roadmap.courses) {
      const prog = c.topics.find((t) => t.is_in_progress);
      if (prog) {
        foundCurrentCode = prog.code;
        break;
      }
    }
    if (!foundCurrentCode) {
      for (const c of roadmap.courses) {
        const notDone = c.topics.find((t) => !t.is_mastered);
        if (notDone) {
          foundCurrentCode = notDone.code;
          break;
        }
      }
    }
    if (!foundCurrentCode && roadmap.courses[0]?.topics[0]) {
      foundCurrentCode = roadmap.courses[0].topics[0].code;
    }

    let currentY = 50;

    roadmap.courses.forEach((course, cIdx) => {
      const courseNodes = course.topics;
      if (courseNodes.length === 0) return;

      const startX = 60;
      chapterList.push({
        name: course.name,
        round: course.round,
        x: startX,
        y: currentY,
      });

      // Khoảng cách từ tiêu đề học phần xuống hàng thẻ đầu tiên (tránh bị đè chữ)
      const topY = currentY + 54;
      let prevNodeInCourse: MapNode | null = null;

      // Chia thành các hàng: mỗi hàng tối đa 3 chuyên đề theo hình Snake Flow (U-Turn liên tục)
      const COLS = 3;
      courseNodes.forEach((t, tIdx) => {
        const row = Math.floor(tIdx / COLS);
        const isReversed = row % 2 === 1; // Hàng lẻ đi từ phải sang trái
        const col = isReversed ? (COLS - 1) - (tIdx % COLS) : tIdx % COLS;

        const nodeX = startX + col * (NODE_W + COL_GAP) + NODE_W / 2;
        const nodeY = topY + row * (NODE_H + ROW_GAP) + NODE_H / 2;

        const isMastered = t.is_mastered;
        const isCurrent = t.code === foundCurrentCode;
        const state: "completed" | "current" | "locked" = isCurrent
          ? "current"
          : isMastered
          ? "completed"
          : "locked";

        const score = t.current_level !== null && t.current_level !== undefined
          ? Math.round((t.current_level / 5) * 100)
          : isMastered
          ? 60
          : 0;

        const newNode: MapNode = {
          id: t.code,
          topic: t,
          course,
          courseIdx: cIdx,
          colIdx: col,
          rowIdx: row,
          x: nodeX,
          y: nodeY,
          state,
          scorePercent: score,
        };

        nodeList.push(newNode);

        if (prevNodeInCourse) {
          edgeList.push({
            from: prevNodeInCourse.id,
            to: newNode.id,
            state: newNode.state,
          });
        }
        prevNodeInCourse = newNode;
      });

      const totalRows = Math.ceil(courseNodes.length / COLS);
      currentY = topY + totalRows * (NODE_H + ROW_GAP) + COURSE_GAP;
    });

    const curr = nodeList.find((n) => n.state === "current") || nodeList[0] || null;

    return { nodes: nodeList, edges: edgeList, chapters: chapterList, currentNode: curr };
  }, [roadmap]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, MapNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  // Pan & Zoom controls
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.08 : 0.92;
    setScale((prev) => Math.min(2.0, Math.max(0.5, prev * zoomFactor)));
  }, []);

  const hasMoved = useRef(false);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    hasMoved.current = false;
    dragStart.current = { x: e.clientX - translate.x, y: e.clientY - translate.y };
  }, [translate]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return;
    hasMoved.current = true;
    setTranslate({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y,
    });
  }, [isDragging]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleCanvasClick = useCallback(() => {
    if (!hasMoved.current) {
      setSelectedNode(null);
    }
  }, []);

  // Tự động căn giữa màn hình vào Node hiện tại
  const focusOnCurrent = useCallback(() => {
    if (!currentNode || !containerRef.current) return;
    const { clientWidth, clientHeight } = containerRef.current;
    const targetX = clientWidth / 2 - currentNode.x * scale;
    const targetY = clientHeight / 2 - currentNode.y * scale;
    setTranslate({ x: targetX, y: targetY });
  }, [currentNode, scale]);

  useEffect(() => {
    if (currentNode && containerRef.current) {
      focusOnCurrent();
    }
  }, [currentNode]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-3 text-center h-full">
        <div className="w-9 h-9 border-3 border-blue-200 border-t-[#0A3268] rounded-full animate-spin" />
        <p className="text-xs font-semibold text-slate-600">Đang khởi tạo bản đồ tri thức...</p>
      </div>
    );
  }

  if (!roadmap || nodes.length === 0) {
    return (
      <div className="p-8 text-center border border-dashed border-slate-200 bg-slate-50/50 m-5 space-y-2">
        <Compass className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="text-xs font-bold text-slate-800">Chưa có dữ liệu bản đồ tri thức</h3>
        <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
          Lộ trình sẽ hiển thị khi học viên được gán vào chuyên khoa hoặc lớp học.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={handleCanvasClick}
      className={`relative w-full h-full overflow-hidden bg-[#FAFBFC] select-none ${
        isDragging ? "cursor-grabbing" : "cursor-grab"
      }`}
    >
      {/* 1. CaStudy Legend & Control Toolbar ở trên cùng */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Thanh chú thích trạng thái chuẩn CaStudy */}
        <div className="bg-white/95 backdrop-blur-xs border border-slate-200/90 shadow-2xs px-3.5 py-1.5 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-700 pointer-events-auto">
          <div className="flex items-center gap-1.5 font-bold text-[#0A3268]">
            <Compass className="w-3.5 h-3.5" />
            <span>Bản đồ tri thức</span>
          </div>

          <div className="h-3.5 w-px bg-slate-200 hidden sm:block" />

          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            <span>Đã hoàn thành</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0A3268] inline-block ring-2 ring-blue-300" />
            <span>Bạn đang ở đây</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 inline-block" />
            <span>Đang khóa</span>
          </div>
        </div>

        {/* Nút Reset & Zoom Controls góc phải */}
        <div className="bg-white/95 backdrop-blur-xs border border-slate-200/90 shadow-2xs p-1 flex items-center gap-1 text-slate-700 pointer-events-auto">
          {currentNode && (
            <button
              type="button"
              onClick={focusOnCurrent}
              className="px-2.5 py-1 bg-blue-50 text-[#0A3268] hover:bg-blue-100 cursor-pointer text-[11px] font-bold border border-blue-200"
              title="Đưa màn hình về vị trí hiện tại của tôi"
            >
              Vị trí của tôi
            </button>
          )}
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.0, s + 0.15))}
            className="p-1.5 hover:bg-slate-100 cursor-pointer text-slate-600"
            title="Phóng to"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono font-bold px-1 text-slate-500">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, s - 0.15))}
            className="p-1.5 hover:bg-slate-100 cursor-pointer text-slate-600"
            title="Thu nhỏ"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={focusOnCurrent}
            className="p-1.5 hover:bg-slate-100 cursor-pointer text-slate-600 border-l border-slate-200"
            title="Căn giữa vị trí hiện tại"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. SVG Canvas Không Gian Vô Cực */}
      <svg width="100%" height="100%" className="w-full h-full">
        <defs>
          {/* Lưới chấm bi vô cực CaStudy */}
          <pattern id="dotGrid" x="0" y="0" width="28" height="28" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.1" fill="#94A3B8" opacity="0.35" />
          </pattern>

          {/* Mũi tên kết nối */}
          <marker id="arrowCompleted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#10B981" />
          </marker>
          <marker id="arrowCurrent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#0A3268" />
          </marker>
          <marker id="arrowLocked" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#94A3B8" opacity="0.5" />
          </marker>
        </defs>

        {/* Nền Dot Grid di chuyển theo pan */}
        <rect
          x={-5000}
          y={-5000}
          width={15000}
          height={15000}
          fill="url(#dotGrid)"
          transform={`translate(${translate.x}, ${translate.y}) scale(${scale})`}
        />

        {/* Cụm đối tượng di chuyển theo Pan & Zoom */}
        <g transform={`translate(${translate.x}, ${translate.y}) scale(${scale})`}>
          {/* Tiêu đề Học phần (Chapter Banners dùng foreignObject và icon thư viện) */}
          {chapters.map((ch, idx) => (
            <foreignObject
              key={idx}
              x={ch.x}
              y={ch.y - 10}
              width={800}
              height={40}
              className="select-none pointer-events-none"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-800 bg-blue-50 px-3 py-1 rounded-full border border-blue-200 shrink-0">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>HỌC PHẦN {ch.round}</span>
                </span>
                <span className="text-sm font-extrabold text-slate-800 truncate">
                  {ch.name}
                </span>
              </div>
            </foreignObject>
          ))}

          {/* Đường cong mũi tên nối giữa các Node theo dạng Snake Flow U-Turn */}
          {edges.map((e, idx) => {
            const fromN = nodeMap.get(e.from);
            const toN = nodeMap.get(e.to);
            if (!fromN || !toN) return null;

            let pathD = "";
            const isSameRow = fromN.rowIdx === toN.rowIdx && fromN.courseIdx === toN.courseIdx;

            if (isSameRow) {
              // Đi ngang cùng một hàng
              if (toN.x > fromN.x) {
                // Đi từ trái sang phải
                const sx = fromN.x + NODE_W / 2;
                const sy = fromN.y;
                const ex = toN.x - NODE_W / 2;
                const ey = toN.y;
                pathD = `M ${sx} ${sy} L ${ex} ${ey}`;
              } else {
                // Đi từ phải sang trái (ở hàng đảo ngược)
                const sx = fromN.x - NODE_W / 2;
                const sy = fromN.y;
                const ex = toN.x + NODE_W / 2;
                const ey = toN.y;
                pathD = `M ${sx} ${sy} L ${ex} ${ey}`;
              }
            } else {
              // Khác hàng: Cua chữ U (U-Turn) ở mép phải hoặc mép trái
              if (fromN.colIdx === toN.colIdx) {
                // Cột ở mép phải (quay đầu từ hàng chẵn xuống hàng lẻ)
                const isRightEdge = fromN.x > 300;
                if (isRightEdge) {
                  const sx = fromN.x + NODE_W / 2;
                  const sy = fromN.y;
                  const ex = toN.x + NODE_W / 2;
                  const ey = toN.y;
                  const uArc = 50;
                  pathD = `M ${sx} ${sy} C ${sx + uArc} ${sy}, ${ex + uArc} ${ey}, ${ex} ${ey}`;
                } else {
                  // Cột ở mép trái (quay đầu từ hàng lẻ xuống hàng chẵn)
                  const sx = fromN.x - NODE_W / 2;
                  const sy = fromN.y;
                  const ex = toN.x - NODE_W / 2;
                  const ey = toN.y;
                  const uArc = 50;
                  pathD = `M ${sx} ${sy} C ${sx - uArc} ${sy}, ${ex - uArc} ${ey}, ${ex} ${ey}`;
                }
              } else {
                // Chuyển giữa các học phần khác nhau: đi từ dưới node trước xuống trên node sau
                const sx = fromN.x;
                const sy = fromN.y + NODE_H / 2;
                const ex = toN.x;
                const ey = toN.y - NODE_H / 2;
                const dy = (ey - sy) * 0.5;
                pathD = `M ${sx} ${sy} C ${sx} ${sy + dy}, ${ex} ${ey - dy}, ${ex} ${ey}`;
              }
            }

            const isDone = e.state === "completed";
            const isCur = e.state === "current";

            return (
              <path
                key={idx}
                d={pathD}
                fill="none"
                stroke={isDone ? "#10B981" : isCur ? "#0A3268" : "#CBD5E1"}
                strokeWidth={isCur ? 2.5 : 1.8}
                strokeDasharray={isDone ? "none" : "5,4"}
                markerEnd={
                  isDone
                    ? "url(#arrowCompleted)"
                    : isCur
                    ? "url(#arrowCurrent)"
                    : "url(#arrowLocked)"
                }
              />
            );
          })}

          {/* Danh sách các Node dạng Thẻ Bo Viền Màu (CaStudy Style với Icon thư viện lucide-react) */}
          {nodes.map((n) => {
            const isSelected = selectedNode?.id === n.id;
            const isCompleted = n.state === "completed";
            const isCurrent = n.state === "current";
            const isLocked = n.state === "locked";

            const borderColor = isCompleted
              ? "#10B981"
              : isCurrent
              ? "#0A3268"
              : n.scorePercent >= 70
              ? "#10B981"
              : n.scorePercent >= 40
              ? "#F59E0B"
              : n.scorePercent > 0
              ? "#EF4444"
              : "#E2E8F0";

            return (
              <g
                key={n.id}
                transform={`translate(${n.x - NODE_W / 2}, ${n.y - NODE_H / 2})`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNode(n);
                }}
                className="cursor-pointer transition-transform"
              >
                {/* Viền ngoài thẻ với bo tròn rx=16 */}
                {isCurrent && (
                  <rect
                    x={-4}
                    y={-4}
                    width={NODE_W + 8}
                    height={NODE_H + 8}
                    rx={20}
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    opacity={0.6}
                    className="animate-pulse"
                  />
                )}
                <rect
                  x={0}
                  y={0}
                  width={NODE_W}
                  height={NODE_H}
                  rx={16}
                  fill={isCurrent ? "#F0F7FF" : "#FFFFFF"}
                  stroke={borderColor}
                  strokeWidth={isCurrent ? 2.5 : isCompleted ? 2 : 1.8}
                  filter={isSelected ? "drop-shadow(0 4px 12px rgba(10,50,104,0.18))" : "drop-shadow(0 1px 3px rgba(0,0,0,0.04))"}
                />

                {/* Dùng foreignObject để render trực tiếp HTML & Icon từ thư viện lucide-react */}
                <foreignObject
                  x={14}
                  y={10}
                  width={NODE_W - 28}
                  height={NODE_H - 20}
                  className="select-none pointer-events-none"
                >
                  <div className="w-full h-full flex flex-col justify-between">
                    {/* Hàng 1: Tên chuyên đề tự động xuống dòng đầy đủ (không cắt ...) & Huy hiệu điểm % */}
                    <div className="flex items-start justify-between gap-2.5 min-w-0">
                      <span className="text-[12px] font-bold text-slate-800 leading-snug break-words hyphens-auto min-w-0 line-clamp-3">
                        {n.topic.name}
                      </span>
                      <span
                        className="shrink-0 text-[10.5px] font-mono font-bold px-1.5 py-0.5 rounded-full border shadow-2xs mt-0.5"
                        style={{
                          borderColor: borderColor,
                          color: isLocked ? "#94A3B8" : borderColor,
                          backgroundColor: isLocked ? "#F8FAFC" : "#FFFFFF",
                        }}
                      >
                        {n.scorePercent}%
                      </span>
                    </div>

                    {/* Hàng 2: Nhãn trạng thái viên thuốc kèm icon từ thư viện Lucide */}
                    <div className="flex items-center pt-1.5">
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0A3268] bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 shadow-2xs">
                          <Flame className="w-3 h-3 text-amber-500 fill-amber-500" />
                          <span>Bạn đang ở đây</span>
                        </span>
                      ) : isCompleted ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Hoàn thành</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                          <Lock className="w-2.5 h-2.5 text-slate-400" />
                          <span>Đang khóa</span>
                        </span>
                      )}
                    </div>
                  </div>
                </foreignObject>
              </g>
            );
          })}
        </g>
      </svg>

      {/* 3. Sidebar Detail Drawer Full Height 100% khi click vào Node */}
      {selectedNode && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-0 right-0 bottom-0 z-30 w-80 sm:w-96 bg-white border-l border-slate-200 shadow-2xl flex flex-col h-full rounded-none animate-in slide-in-from-right duration-200"
        >
          {/* Header Drawer */}
          <div className="p-4 border-b border-slate-200 flex items-start justify-between bg-slate-50/60">
            <div className="min-w-0 pr-3">
              <h4 className="text-sm font-extrabold text-slate-900 leading-snug">
                {selectedNode.topic.name}
              </h4>
              <span className="font-mono text-[11px] text-slate-400 block mt-1">
                Mã chuyên đề: {selectedNode.topic.code}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              className="text-slate-400 hover:text-slate-700 hover:bg-slate-200/50 text-sm font-bold w-7 h-7 flex items-center justify-center cursor-pointer transition-colors"
            >
              ✕
            </button>
          </div>

          {/* Body Drawer Cuộn được */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Tiến độ làm chủ */}
            <div className="p-3 bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 font-medium">Mức độ làm chủ:</span>
                <span className="font-extrabold text-[#0A3268]">
                  {selectedNode.scorePercent}% (Mức {selectedNode.topic.current_level ?? 0}/5)
                </span>
              </div>
              <div className="w-full bg-slate-200 h-2">
                <div
                  className={`h-full ${
                    selectedNode.scorePercent >= 70
                      ? "bg-emerald-500"
                      : selectedNode.scorePercent >= 40
                      ? "bg-amber-500"
                      : "bg-red-500"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, selectedNode.scorePercent))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-500">Trạng thái:</span>
                <span
                  className={`font-bold ${
                    selectedNode.state === "completed"
                      ? "text-emerald-700"
                      : selectedNode.state === "current"
                      ? "text-[#0A3268]"
                      : "text-slate-500"
                  }`}
                >
                  {selectedNode.state === "completed"
                    ? "Đã hoàn thành"
                    : selectedNode.state === "current"
                    ? "Bạn đang ở đây"
                    : "Đang khóa"}
                </span>
              </div>
            </div>

            {/* Mô tả thông tin chuyên đề */}
            <div className="space-y-3">
              <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Thông tin học phần
              </h5>
              <div className="text-xs text-slate-600 space-y-2 leading-relaxed bg-white p-3 border border-slate-200">
                <p>
                  <strong className="text-slate-800">Học phần:</strong> {selectedNode.course.name}
                </p>
                <p>
                  <strong className="text-slate-800">Chuyên đề:</strong> {selectedNode.topic.name}
                </p>
                {selectedNode.topic.description && (
                  <p className="text-slate-500 italic">
                    {selectedNode.topic.description}
                  </p>
                )}
                {/* Năng lực gắn liền */}
                {((selectedNode.topic.competencies && selectedNode.topic.competencies.length > 0) ||
                  (selectedNode.topic.competency_codes && selectedNode.topic.competency_codes.length > 0)) && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <span className="font-semibold text-slate-800 block text-xs">
                      Năng lực đầu ra gắn liền:
                    </span>
                    <div className="space-y-1.5">
                      {selectedNode.topic.competencies && selectedNode.topic.competencies.length > 0 ? (
                        selectedNode.topic.competencies.map((comp) => (
                          <div
                            key={comp.code}
                            className="p-2 bg-slate-50 border border-slate-200 text-xs flex flex-col gap-0.5"
                          >
                            <span className="font-mono text-[10px] font-bold text-[#0A3268]">
                              {comp.code}
                            </span>
                            {comp.name ? (
                              <span className="text-slate-700 font-medium leading-snug">
                                {comp.name}
                              </span>
                            ) : null}
                          </div>
                        ))
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedNode.topic.competency_codes.map((code) => (
                            <span
                              key={code}
                              className="font-mono text-[10px] font-bold bg-blue-50 text-[#0A3268] border border-blue-200 px-1.5 py-0.5"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer Drawer */}
          <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedNode(null)}
              className="text-xs h-9 px-4 rounded-none cursor-pointer"
            >
              Đóng
            </Button>
            {selectedNode.state === "current" && onGoToLearningPath && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setSelectedNode(null);
                  onGoToLearningPath();
                }}
                className="bg-[#0A3268] hover:bg-[#082852] text-white text-xs font-bold h-9 px-4 rounded-none cursor-pointer flex items-center gap-1.5"
              >
                <span>Vào lộ trình học</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
