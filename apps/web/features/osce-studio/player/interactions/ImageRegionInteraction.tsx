"use client";

import React from "react";
import { Check } from "lucide-react";

export interface RegionItemConfig {
  id: string;
  label?: string;
  vertices: [number, number][];
}

interface ImageRegionOverlay2DProps {
  regions: RegionItemConfig[];
  selectedRegions: string[];
  correctRegionIds?: string[];
  revealed?: boolean;
  imgW: number;
  radius: number;
  onToggleRegion: (id: string) => void;
}

export function ImageRegionOverlay2D({
  regions,
  selectedRegions,
  correctRegionIds = [],
  revealed = false,
  imgW,
  radius,
  onToggleRegion,
}: ImageRegionOverlay2DProps) {
  return (
    <g>
      {regions.map((reg, idx) => {
        const isSelected = selectedRegions.includes(reg.id);
        const isExpected = revealed && correctRegionIds.includes(reg.id);
        const isWrong = revealed && isSelected && !isExpected;

        const fill = isExpected
          ? "rgba(5, 150, 105, 0.32)"
          : isWrong
          ? "rgba(220, 38, 38, 0.28)"
          : isSelected
          ? "rgba(29, 78, 216, 0.30)"
          : "rgba(15, 23, 42, 0.08)";

        const stroke = isExpected
          ? "#059669"
          : isWrong
          ? "#DC2626"
          : isSelected
          ? "#1D4ED8"
          : "#64748B";

        const cx =
          reg.vertices.reduce((s, [x]) => s + x, 0) / Math.max(reg.vertices.length, 1);
        const cy =
          reg.vertices.reduce((s, [, y]) => s + y, 0) / Math.max(reg.vertices.length, 1);

        return (
          <g
            key={reg.id}
            onClick={() => {
              if (!revealed) onToggleRegion(reg.id);
            }}
            className={revealed ? "cursor-default" : "cursor-pointer"}
          >
            <polygon
              points={reg.vertices.map(([x, y]) => `${x},${y}`).join(" ")}
              fill={fill}
              stroke={stroke}
              strokeWidth={Math.max(imgW * 0.004, 2)}
            />
            <circle
              cx={cx}
              cy={cy}
              r={radius * 0.85}
              fill={isSelected || isExpected ? stroke : "rgba(255,255,255,0.92)"}
              stroke={stroke}
              strokeWidth={1.5}
              pointerEvents="none"
            />
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              fill={isSelected || isExpected ? "#ffffff" : "#0f172a"}
              fontSize={radius * 0.9}
              fontWeight={700}
              pointerEvents="none"
            >
              {idx + 1}
            </text>
          </g>
        );
      })}
    </g>
  );
}

interface ImageRegionSidePanelProps {
  regions: RegionItemConfig[];
  selectedRegions: string[];
  correctRegionIds?: string[];
  revealed?: boolean;
  onToggleRegion: (id: string) => void;
}

export function ImageRegionSidePanel({
  regions,
  selectedRegions,
  correctRegionIds = [],
  revealed = false,
  onToggleRegion,
}: ImageRegionSidePanelProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700">Các vùng trên ảnh</span>
        <span className="font-bold text-[#0A3268]">
          Đã chọn {selectedRegions.length} vùng
        </span>
      </div>

      <div className="space-y-1.5">
        {regions.map((reg, idx) => {
          const isSelected = selectedRegions.includes(reg.id);
          const isExpected = revealed && correctRegionIds.includes(reg.id);
          const isWrong = revealed && isSelected && !isExpected;

          return (
            <button
              key={reg.id}
              type="button"
              disabled={revealed}
              onClick={() => onToggleRegion(reg.id)}
              className={`flex w-full items-center gap-2.5 border px-3 py-2 text-left text-xs transition-colors ${
                isExpected
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : isWrong
                  ? "border-rose-300 bg-rose-50 text-rose-700"
                  : isSelected
                  ? "border-[#0A3268] bg-blue-50 text-[#0A3268]"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
              } ${revealed ? "cursor-default" : "cursor-pointer"}`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center text-[11px] font-bold ${
                  isExpected
                    ? "bg-emerald-600 text-white"
                    : isWrong
                    ? "bg-rose-600 text-white"
                    : isSelected
                    ? "bg-[#0A3268] text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {idx + 1}
              </span>
              <span className="flex-1 font-medium">
                {revealed && reg.label ? reg.label : `Vùng ${idx + 1}`}
              </span>
              {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500">
        Chạm trực tiếp vào vùng trên hình ảnh hoặc chọn theo số thứ tự phía trên.
      </p>
    </div>
  );
}
