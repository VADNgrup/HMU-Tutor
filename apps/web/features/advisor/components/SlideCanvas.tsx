"use client";

import { useEffect, useRef, useState } from "react";
import type { LectureScene, SlideElement } from "../services/lecture.api";

const BASE_WIDTH = 1000;
const BASE_HEIGHT = 562.5;
const CHART_COLORS = ["#0A3268", "#1D4ED8", "#2563EB", "#3B82F6", "#60A5FA", "#93C5FD"];

interface SlideCanvasProps {
  scene: LectureScene;
  sceneIndex: number;
  totalScenes: number;
  activeElementId?: string | null;
  isThumbnail?: boolean;
  editable?: boolean;
  selectedElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onUpdateElement?: (id: string, patch: Partial<SlideElement>) => void;
}

function parseCardContent(el: SlideElement): {
  title: string;
  number: string;
  bullets: string[];
  accent: string;
} {
  const style = el.style || {};
  const explicitTitle = typeof style.title === "string" ? style.title.trim() : "";
  const explicitNumber = typeof style.number === "string" ? style.number.trim() : "";
  const accent = typeof style.accent === "string" ? style.accent : "#0A3268";

  const rawLines = (el.content || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (explicitTitle) {
    const bullets = rawLines.map((l) => l.replace(/^[-•*]\s*/, ""));
    return { title: explicitTitle, number: explicitNumber, bullets, accent };
  }

  if (rawLines.length > 1 && !rawLines[0].startsWith("-") && !rawLines[0].startsWith("•")) {
    return {
      title: rawLines[0],
      number: explicitNumber,
      bullets: rawLines.slice(1).map((l) => l.replace(/^[-•*]\s*/, "")),
      accent,
    };
  }

  return {
    title: "",
    number: explicitNumber,
    bullets: rawLines.map((l) => l.replace(/^[-•*]\s*/, "")),
    accent,
  };
}

function renderChartBody(el: SlideElement) {
  const style = el.style || {};
  const chartType = typeof style.chart_type === "string" ? style.chart_type : "bar";
  const title = typeof style.title === "string" ? style.title : el.content || "Biểu đồ số liệu";
  const unit = typeof style.unit === "string" ? style.unit : "";
  const labels = Array.isArray(style.labels) ? (style.labels as string[]) : ["Nhóm A", "Nhóm B", "Nhóm C"];
  const rawValues = Array.isArray(style.values) ? style.values : [40, 35, 25];
  const values = rawValues.map((v) => (typeof v === "number" ? v : Number(v) || 0));
  const maxVal = Math.max(...values, 1);

  if (chartType === "pie") {
    const total = values.reduce((a, b) => a + b, 0) || 1;
    let cumulative = 0;
    const slices = values.map((v, idx) => {
      const startAngle = (cumulative / total) * 2 * Math.PI - Math.PI / 2;
      cumulative += v;
      const endAngle = (cumulative / total) * 2 * Math.PI - Math.PI / 2;
      const x1 = 90 + 70 * Math.cos(startAngle);
      const y1 = 90 + 70 * Math.sin(startAngle);
      const x2 = 90 + 70 * Math.cos(endAngle);
      const y2 = 90 + 70 * Math.sin(endAngle);
      const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
      const d = `M 90 90 L ${x1} ${y1} A 70 70 0 ${largeArc} 1 ${x2} ${y2} Z`;
      return {
        d,
        color: CHART_COLORS[idx % CHART_COLORS.length],
        label: labels[idx] || `#${idx + 1}`,
        val: v,
        pct: Math.round((v / total) * 100),
      };
    });

    return (
      <div className="p-4 h-full flex flex-col">
        <div className="text-[15px] font-bold text-[#0A3268] mb-2 truncate">{title}</div>
        <div className="flex-1 flex items-center gap-4 min-h-0">
          <svg viewBox="0 0 180 180" className="w-40 h-40 shrink-0">
            {slices.map((s, i) => (
              <path key={i} d={s.d} fill={s.color} stroke="#FFFFFF" strokeWidth="2" />
            ))}
            <circle cx="90" cy="90" r="32" fill="#FFFFFF" />
          </svg>
          <div className="flex-1 space-y-2 overflow-hidden">
            {slices.map((s, i) => (
              <div key={i} className="flex items-center justify-between text-[13px] gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span style={{ backgroundColor: s.color }} className="w-3 h-3 rounded-xs shrink-0" />
                  <span className="text-slate-700 truncate">{s.label}</span>
                </div>
                <span className="font-bold text-slate-900 shrink-0">
                  {s.val}{unit} ({s.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (chartType === "line") {
    const w = 420;
    const h = 190;
    const padX = 36;
    const padY = 24;
    const stepX = values.length > 1 ? (w - padX * 2) / (values.length - 1) : 0;
    const points = values.map((v, i) => ({
      x: padX + i * stepX,
      y: h - padY - (v / maxVal) * (h - padY * 2),
      val: v,
      label: labels[i] || "",
    }));
    const poly = points.map((p) => `${p.x},${p.y}`).join(" ");

    return (
      <div className="p-4 h-full flex flex-col">
        <div className="text-[15px] font-bold text-[#0A3268] mb-2 truncate">{title}</div>
        <div className="flex-1 min-h-0">
          <svg viewBox={`0 0 ${w} ${h + 22}`} className="w-full h-full">
            {[0, 0.5, 1].map((t, i) => {
              const y = h - padY - t * (h - padY * 2);
              return (
                <line key={i} x1={padX} y1={y} x2={w - padX} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              );
            })}
            <polyline fill="none" stroke="#0A3268" strokeWidth="3" points={poly} />
            {points.map((p, i) => (
              <g key={i}>
                <circle cx={p.x} cy={p.y} r="5" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="2" />
                <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0A3268">
                  {p.val}{unit}
                </text>
                <text x={p.x} y={h + 12} textAnchor="middle" fontSize="11" fill="#475569">
                  {p.label.slice(0, 14)}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 h-full flex flex-col">
      <div className="text-[15px] font-bold text-[#0A3268] mb-3 truncate">{title}</div>
      <div className="flex-1 flex items-end justify-around gap-3 pt-4 pb-1 px-2 border-b border-slate-200 min-h-0">
        {values.map((v, i) => {
          const pct = Math.max(8, Math.round((v / maxVal) * 100));
          return (
            <div key={i} className="flex-1 flex flex-col items-center justify-end h-full min-w-0">
              <span className="text-[12px] font-bold text-[#0A3268] mb-1">
                {v}{unit}
              </span>
              <div
                style={{
                  height: `${pct}%`,
                  backgroundColor: CHART_COLORS[i % CHART_COLORS.length],
                }}
                className="w-full max-w-[54px] rounded-t transition-all"
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-around gap-2 pt-2">
        {labels.map((lbl, i) => (
          <span key={i} className="flex-1 text-center text-[11px] font-medium text-slate-600 truncate">
            {lbl}
          </span>
        ))}
      </div>
    </div>
  );
}

function renderInnerElement(
  el: SlideElement,
  isHighlighted: boolean,
  isDimmed: boolean
) {
  const style = el.style || {};

  if (el.type === "badge") {
    const bg = typeof style.bg === "string" ? style.bg : "#EFF6FF";
    const color = typeof style.color === "string" ? style.color : "#0A3268";
    return (
      <div className="w-full h-full flex items-center">
        <span
          style={{ backgroundColor: bg, color }}
          className="inline-flex items-center px-3 py-1 text-[13px] font-bold uppercase tracking-wider border border-blue-200/80 rounded-sm"
        >
          {el.content}
        </span>
      </div>
    );
  }

  if (el.type === "heading") {
    const color = typeof style.color === "string" ? style.color : "#0A3268";
    return (
      <div className="w-full h-full flex flex-col justify-center">
        <h2
          style={{ color }}
          className="text-[28px] font-extrabold leading-tight tracking-tight truncate"
        >
          {el.content}
        </h2>
        <div className="w-16 h-[3px] bg-[#0A3268] mt-1.5" />
      </div>
    );
  }

  if (el.type === "chart") {
    return (
      <div
        className={`w-full h-full rounded-md overflow-hidden border transition-all duration-300 bg-white ${
          isHighlighted
            ? "border-[#0A3268] ring-4 ring-[#0A3268]/20 shadow-lg"
            : isDimmed
            ? "border-slate-200 opacity-45"
            : "border-slate-200 shadow-xs"
        }`}
      >
        <div className="h-1.5 w-full bg-[#0A3268]" />
        <div className="h-[calc(100%-6px)]">{renderChartBody(el)}</div>
      </div>
    );
  }

  if (el.type === "image") {
    const src = typeof style.src === "string" ? style.src : "";
    const caption = typeof style.caption === "string" ? style.caption : el.content;
    return (
      <div
        className={`w-full h-full rounded-md overflow-hidden border transition-all duration-300 bg-white flex flex-col ${
          isHighlighted
            ? "border-[#0A3268] ring-4 ring-[#0A3268]/20 shadow-lg"
            : isDimmed
            ? "border-slate-200 opacity-45"
            : "border-slate-200 shadow-xs"
        }`}
      >
        <div className="flex-1 bg-slate-50 flex items-center justify-center overflow-hidden p-2">
          {src ? (
            <img src={src} alt={caption || "Minh họa"} className="max-w-full max-h-full object-contain" draggable={false} />
          ) : (
            <div className="text-center text-slate-400 text-[13px] px-4">
              Chưa có URL ảnh (nhập URL trong chế độ Chỉnh sửa)
            </div>
          )}
        </div>
        {caption && (
          <div className="px-3 py-1.5 text-[12px] text-slate-600 bg-white border-t border-slate-100 text-center truncate">
            {caption}
          </div>
        )}
      </div>
    );
  }

  if (el.type === "table") {
    const headers = Array.isArray(style.headers) ? (style.headers as string[]) : [];
    const rows = Array.isArray(style.rows) ? (style.rows as string[][]) : [];
    return (
      <div
        className={`w-full h-full rounded-md overflow-hidden border transition-all duration-300 bg-white ${
          isHighlighted
            ? "border-[#0A3268] ring-4 ring-[#0A3268]/20 shadow-lg"
            : isDimmed
            ? "border-slate-200 opacity-45"
            : "border-slate-200 shadow-xs"
        }`}
      >
        <table className="w-full h-full border-collapse text-left">
          {headers.length > 0 && (
            <thead>
              <tr className="bg-[#0A3268] text-white">
                {headers.map((h, i) => (
                  <th key={i} className="px-4 py-2.5 text-[14px] font-bold border-r border-white/15 last:border-r-0">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx} className={rIdx % 2 === 0 ? "bg-white" : "bg-slate-50/80"}>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className="px-4 py-2.5 text-[14px] text-slate-700 border-t border-r border-slate-200 last:border-r-0 align-top leading-snug"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (el.type === "callout") {
    const { title, bullets } = parseCardContent(el);
    return (
      <div
        className={`w-full h-full rounded-md p-4 border-l-4 border-[#0A3268] transition-all duration-300 flex flex-col justify-center ${
          isHighlighted
            ? "bg-blue-50 ring-4 ring-[#0A3268]/20 shadow-md"
            : isDimmed
            ? "bg-blue-50/40 opacity-45"
            : "bg-blue-50/75"
        }`}
      >
        {title && (
          <div className="text-[15px] font-bold text-[#0A3268] mb-1">
            {title}
          </div>
        )}
        <div className="text-[14px] text-slate-800 leading-relaxed space-y-1">
          {bullets.map((b, i) => (
            <p key={i}>{b}</p>
          ))}
        </div>
      </div>
    );
  }

  const { title, number, bullets, accent } = parseCardContent(el);
  return (
    <div
      className={`w-full h-full rounded-md bg-white border transition-all duration-300 flex flex-col overflow-hidden ${
        isHighlighted
          ? "border-[#0A3268] ring-4 ring-[#0A3268]/20 shadow-lg"
          : isDimmed
          ? "border-slate-200 opacity-45"
          : "border-slate-200/90 shadow-xs"
      }`}
    >
      <div style={{ backgroundColor: accent }} className="h-1.5 w-full shrink-0" />
      <div className="p-5 flex-1 flex flex-col overflow-hidden">
        {(title || number) && (
          <div className="flex items-center gap-2.5 mb-3 shrink-0">
            {number && (
              <span
                style={{ backgroundColor: accent }}
                className="inline-flex items-center justify-center w-7 h-7 rounded text-[13px] font-bold text-white shrink-0"
              >
                {number}
              </span>
            )}
            {title && (
              <h3 className="text-[17px] font-bold text-slate-900 leading-snug line-clamp-2">
                {title}
              </h3>
            )}
          </div>
        )}
        <ul className="space-y-2.5 flex-1 overflow-hidden">
          {bullets.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-[15px] text-slate-700 leading-relaxed">
              <span
                style={{ backgroundColor: accent }}
                className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function SlideCanvas({
  scene,
  sceneIndex,
  totalScenes,
  activeElementId,
  isThumbnail = false,
  editable = false,
  selectedElementId,
  onSelectElement,
  onUpdateElement,
}: SlideCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const width = el.clientWidth;
      if (width > 0) {
        setScale(width / BASE_WIDTH);
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const startDrag = (
    e: React.PointerEvent,
    el: SlideElement,
    mode: "move" | "resize"
  ) => {
    if (!editable || !onUpdateElement) return;
    e.stopPropagation();
    onSelectElement?.(el.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = el.x;
    const origY = el.y;
    const origW = el.w;
    const origH = el.h;

    const onMove = (ev: PointerEvent) => {
      const dxPct = ((ev.clientX - startX) / scale / BASE_WIDTH) * 100;
      const dyPct = ((ev.clientY - startY) / scale / BASE_HEIGHT) * 100;

      if (mode === "move") {
        const nextX = Math.max(0, Math.min(100 - origW, origX + dxPct));
        const nextY = Math.max(0, Math.min(100 - origH, origY + dyPct));
        onUpdateElement(el.id, {
          x: Math.round(nextX * 10) / 10,
          y: Math.round(nextY * 10) / 10,
        });
      } else {
        const nextW = Math.max(12, Math.min(100 - origX, origW + dxPct));
        const nextH = Math.max(8, Math.min(100 - origY, origH + dyPct));
        onUpdateElement(el.id, {
          w: Math.round(nextW * 10) / 10,
          h: Math.round(nextH * 10) / 10,
        });
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const rawElements = (scene.elements || []).filter(
    (el) =>
      editable ||
      (el.content && el.content.trim().length > 0) ||
      (el.type === "table" && Array.isArray(el.style?.rows)) ||
      el.type === "chart" ||
      el.type === "image"
  );

  const visibleElements = rawElements.map((el) => {
    const isHeader = el.type === "heading" || el.type === "badge";
    if (isHeader) return el;

    let adjustedH = Math.min(el.h, 93 - el.y);
    for (const other of rawElements) {
      if (other.id === el.id || other.type === "heading" || other.type === "badge") {
        continue;
      }
      const horizOverlap = el.x < other.x + other.w - 1 && el.x + el.w > other.x + 1;
      if (horizOverlap && other.y > el.y + 4 && el.y + adjustedH > other.y - 2.5) {
        adjustedH = Math.max(12, other.y - el.y - 3);
      }
    }
    return adjustedH !== el.h ? { ...el, h: adjustedH } : el;
  });

  return (
    <div
      ref={containerRef}
      onClick={() => editable && onSelectElement?.(null)}
      className={`relative w-full aspect-video overflow-hidden select-none ${
        isThumbnail ? "pointer-events-none" : "shadow-md border border-slate-200/90 rounded-md"
      }`}
      style={{ backgroundColor: scene.background || "#FFFFFF" }}
    >
      <div
        style={{
          width: BASE_WIDTH,
          height: BASE_HEIGHT,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          backgroundColor: scene.background || "#FFFFFF",
        }}
        className="relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#0A3268]" />

        <div
          className="absolute inset-0 pointer-events-none opacity-[0.03]"
          style={{
            backgroundImage:
              "radial-gradient(#0A3268 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        {visibleElements.map((el) => {
          const isStaticHeader = el.type === "heading" || el.type === "badge";
          const isHighlighted = !isThumbnail && !editable && activeElementId === el.id;
          const isDimmed =
            !isThumbnail &&
            !editable &&
            Boolean(activeElementId) &&
            !isHighlighted &&
            !isStaticHeader;
          const isSelected = editable && selectedElementId === el.id;

          return (
            <div
              key={el.id}
              onPointerDown={(e) => editable && startDrag(e, el, "move")}
              onClick={(e) => {
                if (editable) {
                  e.stopPropagation();
                  onSelectElement?.(el.id);
                }
              }}
              style={{
                position: "absolute",
                left: `${Math.max(0, Math.min(96, el.x))}%`,
                top: `${Math.max(0, Math.min(94, el.y))}%`,
                width: `${Math.max(6, Math.min(100 - el.x, el.w))}%`,
                height: `${Math.max(5, Math.min(100 - el.y, el.h))}%`,
              }}
              className={`${editable ? "cursor-move" : ""} ${
                isSelected ? "outline-2 outline-dashed outline-[#0A3268] outline-offset-2 z-30" : ""
              }`}
            >
              {renderInnerElement(el, isHighlighted, isDimmed)}
              {isSelected && (
                <div
                  onPointerDown={(e) => startDrag(e, el, "resize")}
                  className="absolute -right-2 -bottom-2 w-4 h-4 bg-[#0A3268] border-2 border-white rounded-xs cursor-nwse-resize shadow z-40"
                />
              )}
            </div>
          );
        })}

        <div className="absolute bottom-2.5 right-5 text-[12px] font-semibold text-slate-400 tracking-wide">
          HMU Tutor · {String(sceneIndex + 1).padStart(2, "0")} / {String(totalScenes).padStart(2, "0")}
        </div>
      </div>
    </div>
  );
}
