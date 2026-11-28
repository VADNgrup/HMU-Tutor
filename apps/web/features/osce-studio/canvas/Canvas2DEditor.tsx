"use client";

import React, { useRef, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  TemplateAnchorItem,
  TemplatePointItem,
  TemplateRegionItem,
} from "../types/studio.types";

type DragTarget =
  | { kind: "point"; id: string }
  | { kind: "anchor"; id: string }
  | { kind: "vertex"; regionId: string; vertexIndex: number };

interface Canvas2DEditorProps {
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  mode: "points" | "anchors" | "regions";
  points?: TemplatePointItem[];
  anchors?: TemplateAnchorItem[];
  regions?: TemplateRegionItem[];
  correctRegionIds?: string[];
  activePlacementId?: string | null;
  onPlacePoint?: (x: number, y: number) => void;
  onMovePoint?: (id: string, x: number, y: number) => void;
  onMoveRegionVertex?: (regionId: string, vertexIndex: number, x: number, y: number) => void;
  onAddRegion?: (vertices: [number, number][]) => void;
  onImageLoaded?: (w: number, h: number) => void;
  onDropAsset?: (assetId: string) => void;
}

export function Canvas2DEditor({
  imageUrl,
  imageWidth,
  imageHeight,
  mode,
  points = [],
  anchors = [],
  regions = [],
  correctRegionIds = [],
  activePlacementId,
  onPlacePoint,
  onMovePoint,
  onMoveRegionVertex,
  onAddRegion,
  onImageLoaded,
  onDropAsset,
}: Canvas2DEditorProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);
  const [draftVertices, setDraftVertices] = useState<[number, number][]>([]);
  const [dragOver, setDragOver] = useState(false);

  const width = imageWidth || 800;
  const height = imageHeight || 600;
  const radius = Math.max(Math.min(width, height) * 0.022, 10);
  const vertexRadius = Math.max(radius * 0.55, 6);

  const getCoords = (e: React.PointerEvent<SVGSVGElement>): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;

    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const local = pt.matrixTransform(ctm.inverse());
      return [
        Math.round(Math.max(0, Math.min(width, local.x))),
        Math.round(Math.max(0, Math.min(height, local.y))),
      ];
    }

    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * width);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * height);
    return [
      Math.max(0, Math.min(width, x)),
      Math.max(0, Math.min(height, y)),
    ];
  };

  const beginDrag = (e: React.PointerEvent<SVGGElement>, target: DragTarget) => {
    e.preventDefault();
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragTarget(target);
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragTarget) return;
    if (e.target !== e.currentTarget) return;
    const coords = getCoords(e);
    if (!coords) return;

    if (mode === "regions") {
      setDraftVertices((prev) => [...prev, coords]);
      return;
    }

    if (activePlacementId && onPlacePoint) {
      onPlacePoint(coords[0], coords[1]);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    const coords = getCoords(e);
    if (!coords) return;

    if (dragTarget.kind === "vertex") {
      onMoveRegionVertex?.(dragTarget.regionId, dragTarget.vertexIndex, coords[0], coords[1]);
      return;
    }

    onMovePoint?.(dragTarget.id, coords[0], coords[1]);
  };

  const handlePointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragTarget && svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    setDragTarget(null);
  };

  const handleCompleteRegion = () => {
    if (draftVertices.length < 3 || !onAddRegion) return;
    onAddRegion(draftVertices);
    setDraftVertices([]);
  };

  return (
    <div className="space-y-2">
      {mode === "regions" && draftVertices.length > 0 && (
        <div className="flex items-center justify-between border border-blue-200 bg-blue-50 px-3 py-2 text-xs">
          <span className="font-medium text-blue-900">
            Đang vẽ vùng mới ({draftVertices.length} đỉnh — cần ít nhất 3 đỉnh)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDraftVertices([])}
              className="h-7 rounded-none px-2.5 text-xs cursor-pointer"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" />
              Hủy
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={draftVertices.length < 3}
              onClick={handleCompleteRegion}
              className="h-7 rounded-none bg-[#0A3268] px-2.5 text-xs text-white hover:bg-blue-900 cursor-pointer"
            >
              <Check className="mr-1 h-3.5 w-3.5" />
              Hoàn tất vùng
            </Button>
          </div>
        </div>
      )}

      <div
        onDragOver={(e) => {
          if (!onDropAsset) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          setDragOver(false);
          if (!onDropAsset) return;
          e.preventDefault();
          const assetId = e.dataTransfer.getData("application/x-osce-asset");
          if (assetId) onDropAsset(assetId);
        }}
        className={`relative flex justify-center overflow-hidden border bg-[#f4f6f2] p-3 transition-colors ${
          dragOver ? "border-blue-600 ring-2 ring-blue-200" : "border-slate-200"
        }`}
      >
        <div
          className="relative w-full max-w-[700px]"
          style={{ aspectRatio: `${width} / ${height}` }}
        >
          <img
            src={imageUrl}
            alt="Hình minh họa"
            draggable={false}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight && onImageLoaded) {
                onImageLoaded(img.naturalWidth, img.naturalHeight);
              }
            }}
            className="h-full w-full select-none object-contain"
          />
          <svg
            ref={svgRef}
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="xMidYMid meet"
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            className={`absolute inset-0 h-full w-full touch-none ${
              mode === "regions" || activePlacementId ? "cursor-crosshair" : "cursor-default"
            }`}
          >
            {regions.map((region, idx) => {
              const isCorrect = correctRegionIds.includes(region.id);
              const pts = region.vertices.map(([x, y]) => `${x},${y}`).join(" ");
              const cx =
                region.vertices.reduce((acc, [x]) => acc + x, 0) /
                Math.max(region.vertices.length, 1);
              const cy =
                region.vertices.reduce((acc, [, y]) => acc + y, 0) /
                Math.max(region.vertices.length, 1);
              return (
                <g key={region.id}>
                  <polygon
                    points={pts}
                    fill={isCorrect ? "rgba(5, 150, 105, 0.26)" : "rgba(10, 50, 104, 0.16)"}
                    stroke={isCorrect ? "#059669" : "#0A3268"}
                    strokeWidth={Math.max(width * 0.0035, 2)}
                    pointerEvents="none"
                  />
                  <text
                    x={cx}
                    y={cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isCorrect ? "#065F46" : "#0A3268"}
                    fontSize={radius * 1.05}
                    fontWeight={700}
                    pointerEvents="none"
                  >
                    {idx + 1}
                  </text>
                  {mode === "regions" &&
                    region.vertices.map(([vx, vy], vIdx) => (
                      <g
                        key={`${region.id}-v-${vIdx}`}
                        onPointerDown={(e) =>
                          beginDrag(e, {
                            kind: "vertex",
                            regionId: region.id,
                            vertexIndex: vIdx,
                          })
                        }
                        className="cursor-move"
                      >
                        <circle
                          cx={vx}
                          cy={vy}
                          r={vertexRadius}
                          fill={isCorrect ? "#059669" : "#0A3268"}
                          stroke="#ffffff"
                          strokeWidth={2}
                        />
                      </g>
                    ))}
                </g>
              );
            })}

            {draftVertices.length > 0 && (
              <g pointerEvents="none">
                <polyline
                  points={draftVertices.map(([x, y]) => `${x},${y}`).join(" ")}
                  fill="rgba(37, 99, 235, 0.14)"
                  stroke="#D97706"
                  strokeWidth={Math.max(width * 0.004, 2)}
                  strokeDasharray="6 4"
                />
                {draftVertices.map(([x, y], i) => (
                  <circle
                    key={`draft-${i}`}
                    cx={x}
                    cy={y}
                    r={vertexRadius * 0.9}
                    fill="#D97706"
                    stroke="#ffffff"
                    strokeWidth={2}
                  />
                ))}
              </g>
            )}

            {mode === "points" &&
              points.map((pt, idx) => (
                <g
                  key={pt.id}
                  onPointerDown={(e) => beginDrag(e, { kind: "point", id: pt.id })}
                  className="cursor-move"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={activePlacementId === pt.id ? radius * 1.15 : radius}
                    fill={activePlacementId === pt.id ? "#2563EB" : "#0A3268"}
                    stroke="#ffffff"
                    strokeWidth={Math.max(radius * 0.2, 2)}
                  />
                  <text
                    x={pt.x}
                    y={pt.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#ffffff"
                    fontSize={radius * 0.95}
                    fontWeight={700}
                    pointerEvents="none"
                  >
                    {idx + 1}
                  </text>
                  <title>{pt.label}</title>
                </g>
              ))}

            {mode === "anchors" &&
              anchors.map((a, idx) => (
                <g
                  key={a.step_id}
                  onPointerDown={(e) => beginDrag(e, { kind: "anchor", id: a.step_id })}
                  className="cursor-move"
                >
                  <circle
                    cx={a.x}
                    cy={a.y}
                    r={activePlacementId === a.step_id ? radius * 1.15 : radius}
                    fill={activePlacementId === a.step_id ? "#2563EB" : "#D97706"}
                    stroke="#ffffff"
                    strokeWidth={Math.max(radius * 0.2, 2)}
                  />
                  <text
                    x={a.x}
                    y={a.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#ffffff"
                    fontSize={radius * 0.95}
                    fontWeight={700}
                    pointerEvents="none"
                  >
                    {idx + 1}
                  </text>
                </g>
              ))}
          </svg>
        </div>
        {dragTarget && (
          <span className="pointer-events-none absolute bottom-2.5 left-3 border border-blue-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#0A3268]">
            Đang kéo vị trí — thả chuột để lưu
          </span>
        )}
      </div>
    </div>
  );
}
