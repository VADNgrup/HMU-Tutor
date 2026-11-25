"use client";

import React, { useRef, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  TemplateAnchorItem,
  TemplatePointItem,
  TemplateRegionItem,
} from "../types/studio.types";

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
  onAddRegion?: (vertices: [number, number][]) => void;
  onImageLoaded?: (w: number, h: number) => void;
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
  onAddRegion,
  onImageLoaded,
}: Canvas2DEditorProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draftVertices, setDraftVertices] = useState<[number, number][]>([]);

  const width = imageWidth || 800;
  const height = imageHeight || 600;
  const radius = Math.max(Math.min(width, height) * 0.022, 10);

  const getCoords = (e: React.PointerEvent<SVGSVGElement>): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * width);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * height);
    return [
      Math.max(0, Math.min(width, x)),
      Math.max(0, Math.min(height, y)),
    ];
  };

  const handleSvgClick = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingId) return;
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
    if (!draggingId || !onMovePoint) return;
    const coords = getCoords(e);
    if (!coords) return;
    onMovePoint(draggingId, coords[0], coords[1]);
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
            Đang vẽ vùng mới ({draftVertices.length} điểm)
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

      <div className="relative flex justify-center overflow-hidden border border-slate-200 bg-slate-50 p-3">
        <div
          className="relative w-full max-w-[680px]"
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
            onPointerDown={handleSvgClick}
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDraggingId(null)}
            onPointerLeave={() => setDraggingId(null)}
            className={`absolute inset-0 h-full w-full ${
              mode === "regions" || activePlacementId ? "cursor-crosshair" : "cursor-default"
            }`}
          >
            {regions.map((region, idx) => {
              const isCorrect = correctRegionIds.includes(region.id);
              const pts = region.vertices.map(([x, y]) => `${x},${y}`).join(" ");
              return (
                <g key={region.id}>
                  <polygon
                    points={pts}
                    fill={isCorrect ? "rgba(5, 150, 105, 0.28)" : "rgba(10, 50, 104, 0.18)"}
                    stroke={isCorrect ? "#059669" : "#0A3268"}
                    strokeWidth={Math.max(width * 0.004, 2)}
                  />
                  {region.vertices[0] && (
                    <text
                      x={region.vertices[0][0] + 6}
                      y={region.vertices[0][1] + radius}
                      fill="#0f172a"
                      fontSize={radius * 1.1}
                      fontWeight={700}
                    >
                      {idx + 1}
                    </text>
                  )}
                </g>
              );
            })}

            {draftVertices.length > 0 && (
              <g>
                <polyline
                  points={draftVertices.map(([x, y]) => `${x},${y}`).join(" ")}
                  fill="rgba(37, 99, 235, 0.16)"
                  stroke="#2563EB"
                  strokeWidth={Math.max(width * 0.004, 2)}
                  strokeDasharray="6 4"
                />
                {draftVertices.map(([x, y], i) => (
                  <circle
                    key={`draft-${i}`}
                    cx={x}
                    cy={y}
                    r={radius * 0.45}
                    fill="#2563EB"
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
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDraggingId(pt.id);
                  }}
                  className="cursor-move"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={radius}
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
                  >
                    {idx + 1}
                  </text>
                </g>
              ))}

            {mode === "anchors" &&
              anchors.map((a, idx) => (
                <g
                  key={a.step_id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDraggingId(a.step_id);
                  }}
                  className="cursor-move"
                >
                  <circle
                    cx={a.x}
                    cy={a.y}
                    r={radius}
                    fill="#D97706"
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
                  >
                    {idx + 1}
                  </text>
                </g>
              ))}
          </svg>
        </div>
      </div>
    </div>
  );
}
