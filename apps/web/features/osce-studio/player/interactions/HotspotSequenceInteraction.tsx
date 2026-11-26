"use client";

import React from "react";
import { Check, CheckCircle2, Circle } from "lucide-react";
import type { Position3D } from "../../types/studio.types";

export interface HotspotPointConfig {
  id: string;
  label: string;
  x?: number;
  y?: number;
  position3D?: Position3D | null;
}

export interface HiddenPickItem {
  point_id: string;
  position3D?: Position3D;
  x?: number;
  y?: number;
}

interface HotspotOverlay2DProps {
  points: HotspotPointConfig[];
  selectedIds: string[];
  hiddenPicks: HiddenPickItem[];
  hideMarkers: boolean;
  radius: number;
  revealed?: boolean;
  correctOrderIds?: string[];
  onVisiblePointClick: (id: string) => void;
}

export function HotspotOverlay2D({
  points,
  selectedIds,
  hiddenPicks,
  hideMarkers,
  radius,
  revealed = false,
  correctOrderIds = [],
  onVisiblePointClick,
}: HotspotOverlay2DProps) {
  if (hideMarkers) {
    return (
      <g>
        {hiddenPicks.map((p, idx) =>
          p.x !== undefined && p.y !== undefined ? (
            <g key={`${p.point_id}-${idx}`}>
              <circle
                cx={p.x}
                cy={p.y}
                r={radius}
                fill="#1D4ED8"
                stroke="#ffffff"
                strokeWidth={2.5}
              />
              <text
                x={p.x}
                y={p.y}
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
          ) : null
        )}
        {revealed &&
          points.map((pt, idx) =>
            pt.x !== undefined && pt.y !== undefined ? (
              <g key={`expected-${pt.id}`} pointerEvents="none">
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={radius * 1.15}
                  fill="rgba(5, 150, 105, 0.25)"
                  stroke="#059669"
                  strokeWidth={2.5}
                  strokeDasharray="4 3"
                />
                <text
                  x={pt.x}
                  y={pt.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#065F46"
                  fontSize={radius * 0.9}
                  fontWeight={700}
                >
                  {idx + 1}
                </text>
              </g>
            ) : null
          )}
      </g>
    );
  }

  return (
    <g>
      {points.map((pt) => {
        if (pt.x === undefined || pt.y === undefined) return null;
        const orderIdx = selectedIds.indexOf(pt.id);
        const expectedIdx = correctOrderIds.indexOf(pt.id);
        const chosen = orderIdx >= 0;
        const isCorrect = revealed && chosen && orderIdx === expectedIdx;
        const isWrong = revealed && chosen && orderIdx !== expectedIdx;

        const fill = isCorrect
          ? "#059669"
          : isWrong
          ? "#DC2626"
          : chosen
          ? "#1D4ED8"
          : "#0A3268";

        return (
          <g
            key={pt.id}
            onClick={(e) => {
              e.stopPropagation();
              if (!revealed) onVisiblePointClick(pt.id);
            }}
            className={revealed ? "cursor-default" : "cursor-pointer"}
          >
            {!chosen && !revealed && (
              <circle
                cx={pt.x}
                cy={pt.y}
                r={radius * 1.45}
                fill="rgba(10, 50, 104, 0.16)"
                className="animate-pulse"
              />
            )}
            <circle
              cx={pt.x}
              cy={pt.y}
              r={radius}
              fill={fill}
              stroke="#ffffff"
              strokeWidth={2.5}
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
              {revealed && expectedIdx >= 0
                ? String(expectedIdx + 1)
                : chosen
                ? String(orderIdx + 1)
                : "•"}
            </text>
            <title>{pt.label}</title>
          </g>
        );
      })}
    </g>
  );
}

interface HotspotSidePanelProps {
  points: HotspotPointConfig[];
  selectedIds: string[];
  hiddenPicks: HiddenPickItem[];
  hideMarkers: boolean;
  revealed?: boolean;
  onVisiblePointClick: (id: string) => void;
}

export function HotspotSidePanel({
  points,
  selectedIds,
  hiddenPicks,
  hideMarkers,
  revealed = false,
  onVisiblePointClick,
}: HotspotSidePanelProps) {
  if (hideMarkers) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700">Tiến độ định vị</span>
          <span className="font-bold text-[#0A3268]">
            {hiddenPicks.length}/{points.length} mốc
          </span>
        </div>

        <div className="space-y-1.5">
          {points.map((pt, idx) => {
            const picked = hiddenPicks[idx];
            const isCurrent = !picked && idx === hiddenPicks.length;
            return (
              <div
                key={pt.id}
                className={`flex items-center gap-2.5 border px-3 py-2 text-xs ${
                  picked
                    ? "border-blue-200 bg-blue-50/70 text-[#0A3268]"
                    : isCurrent
                    ? "border-[#0A3268] bg-white text-slate-900 font-semibold"
                    : "border-slate-200 bg-slate-50/50 text-slate-500"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center text-[11px] font-bold ${
                    picked
                      ? "bg-[#0A3268] text-white"
                      : isCurrent
                      ? "bg-blue-600 text-white"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {idx + 1}
                </span>
                <span className="flex-1 truncate">{pt.label}</span>
                {picked ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const chosenPoints = selectedIds
    .map((id) => points.find((p) => p.id === id))
    .filter((p): p is HotspotPointConfig => Boolean(p));

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700">Thứ tự bạn đã chọn</span>
          <span className="font-bold text-[#0A3268]">
            {selectedIds.length}/{points.length} mốc
          </span>
        </div>

        {chosenPoints.length === 0 ? (
          <div className="border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
            Chạm trực tiếp lên mô hình hoặc chọn các mốc bên dưới theo đúng thứ tự.
          </div>
        ) : (
          <div className="space-y-1.5">
            {chosenPoints.map((pt, idx) => (
              <div
                key={pt.id}
                className="flex items-center gap-2.5 border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs text-[#0A3268]"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center bg-[#0A3268] text-[11px] font-bold text-white">
                  {idx + 1}
                </span>
                <span className="flex-1 font-medium">{pt.label}</span>
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2 pt-3 border-t border-slate-100">
        <p className="text-xs font-semibold text-slate-700">Danh sách mốc giải phẫu</p>
        <div className="grid grid-cols-1 gap-1.5">
          {points.map((pt) => {
            const idx = selectedIds.indexOf(pt.id);
            const selected = idx >= 0;
            return (
              <button
                key={pt.id}
                type="button"
                disabled={selected || revealed}
                onClick={() => onVisiblePointClick(pt.id)}
                className={`flex items-center gap-2 border px-2.5 py-2 text-left text-xs transition-colors ${
                  selected
                    ? "border-blue-200 bg-blue-50/50 text-slate-500 cursor-default"
                    : "border-slate-200 bg-white text-slate-800 hover:border-[#0A3268] hover:bg-blue-50/30 cursor-pointer"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center text-[11px] font-bold ${
                    selected ? "bg-[#0A3268] text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {selected ? idx + 1 : "·"}
                </span>
                <span className="flex-1 truncate font-medium">{pt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
