"use client";

import React, { useRef } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";

interface SequenceAnchor {
  step_id: string;
  x: number;
  y: number;
}

interface SequenceOverlay2DProps {
  anchors: SequenceAnchor[];
  orderedSteps: Array<{ id: string; text: string }>;
  radius: number;
}

export function SequenceOverlay2D({
  anchors,
  orderedSteps,
  radius,
}: SequenceOverlay2DProps) {
  return (
    <g>
      {anchors.map((a) => {
        const rank = orderedSteps.findIndex((s) => s.id === a.step_id);
        return (
          <g key={a.step_id}>
            <circle
              cx={a.x}
              cy={a.y}
              r={radius}
              fill="#D97706"
              stroke="#ffffff"
              strokeWidth={2.5}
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
              {rank >= 0 ? String(rank + 1) : "•"}
            </text>
          </g>
        );
      })}
    </g>
  );
}

interface SequenceSidePanelProps {
  orderedSteps: Array<{ id: string; text: string }>;
  locked?: boolean;
  onReorder: (nextSteps: Array<{ id: string; text: string }>) => void;
}

export function SequenceSidePanel({
  orderedSteps,
  locked = false,
  onReorder,
}: SequenceSidePanelProps) {
  const dragIndexRef = useRef<number | null>(null);

  const moveItem = (from: number, to: number) => {
    if (locked || to < 0 || to >= orderedSteps.length || from === to) return;
    const copy = [...orderedSteps];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    onReorder(copy);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700">Sắp xếp trình tự thực hiện</span>
        <span className="text-slate-500">{orderedSteps.length} bước</span>
      </div>

      <div className="space-y-1.5">
        {orderedSteps.map((step, idx) => (
          <div
            key={step.id}
            draggable={!locked}
            onDragStart={() => {
              dragIndexRef.current = idx;
            }}
            onDragOver={(e) => {
              if (!locked) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndexRef.current !== null) {
                moveItem(dragIndexRef.current, idx);
                dragIndexRef.current = null;
              }
            }}
            className={`flex items-center gap-2 border border-slate-200 bg-white px-2.5 py-2 text-xs transition-colors ${
              locked ? "opacity-80" : "hover:border-[#0A3268]/60 cursor-grab active:cursor-grabbing"
            }`}
          >
            {!locked && <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
            <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-[#0A3268] text-xs font-bold text-white">
              {idx + 1}
            </span>
            <span className="flex-1 font-medium text-slate-800 leading-snug">{step.text}</span>
            {!locked && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, idx - 1)}
                  className="flex h-6 w-6 items-center justify-center border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                  aria-label="Đưa bước lên"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === orderedSteps.length - 1}
                  onClick={() => moveItem(idx, idx + 1)}
                  className="flex h-6 w-6 items-center justify-center border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                  aria-label="Đưa bước xuống"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <p className="text-[11px] text-slate-500">
        Kéo-thả trực tiếp các dòng hoặc dùng mũi tên lên/xuống để sắp xếp đúng quy trình.
      </p>
    </div>
  );
}
