"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, RotateCcw, Undo2, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Model3DCanvas } from "../canvas/Model3DCanvas";
import type { Model3DMarker, Position3D } from "../types/studio.types";

export interface ExamTemplateConfig {
  media_mode: "MODEL_3D" | "IMAGE_2D" | "AUDIO_ONLY";
  visual_url?: string;
  image_width?: number | null;
  image_height?: number | null;
  audio_url?: string;
  interaction_type: "hotspot-sequence" | "sequence" | "image-region" | "audio-count";
  hide_markers?: boolean;
  prompt: string;
  points?: Array<{
    id: string;
    label: string;
    x?: number;
    y?: number;
    position3D?: Position3D | null;
  }>;
  sequence_items?: Array<{ id: string; text: string }>;
  sequence_anchors?: Array<{
    step_id: string;
    x: number;
    y: number;
    position3D?: Position3D | null;
  }>;
  regions?: Array<{
    id: string;
    vertices: [number, number][];
  }>;
  duration_seconds?: number | null;
  practice_max_score?: number;
}

interface HiddenPickItem {
  point_id: string;
  position3D?: Position3D;
  x?: number;
  y?: number;
}

interface TemplateStationPlayerProps {
  config: ExamTemplateConfig;
  onTelemetryChange: (payload: Record<string, any>) => void;
  onReady?: () => void;
}

export function TemplateStationPlayer({
  config,
  onTelemetryChange,
  onReady,
}: TemplateStationPlayerProps) {
  const readyFiredRef = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hiddenPicks, setHiddenPicks] = useState<HiddenPickItem[]>([]);
  const [orderedSteps, setOrderedSteps] = useState<Array<{ id: string; text: string }>>(() => {
    const items = [...(config.sequence_items || [])];
    if (items.length > 1) {
      const first = items.shift();
      if (first) items.push(first);
    }
    return items;
  });
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [audioCount, setAudioCount] = useState<string>("");

  const fireReadyOnce = () => {
    if (!readyFiredRef.current) {
      readyFiredRef.current = true;
      onReady?.();
    }
  };

  useEffect(() => {
    readyFiredRef.current = false;
    setSelectedIds([]);
    setHiddenPicks([]);
    setSelectedRegions([]);
    setAudioCount("");
    const items = [...(config.sequence_items || [])];
    if (items.length > 1) {
      const first = items.shift();
      if (first) items.push(first);
    }
    setOrderedSteps(items);

    if (config.media_mode === "AUDIO_ONLY" || !config.visual_url) {
      fireReadyOnce();
    }
  }, [config]);

  useEffect(() => {
    if (config.interaction_type === "hotspot-sequence") {
      if (config.hide_markers) {
        onTelemetryChange({ picks: hiddenPicks });
      } else {
        onTelemetryChange({ selected_ids: selectedIds });
      }
    } else if (config.interaction_type === "sequence") {
      onTelemetryChange({ submitted_order: orderedSteps.map((s) => s.id) });
    } else if (config.interaction_type === "image-region") {
      onTelemetryChange({ selected_region_ids: selectedRegions });
    } else if (config.interaction_type === "audio-count") {
      const parsed = audioCount.trim() === "" ? null : Number(audioCount);
      onTelemetryChange({ count: parsed });
    }
  }, [
    config.interaction_type,
    config.hide_markers,
    selectedIds,
    hiddenPicks,
    orderedSteps,
    selectedRegions,
    audioCount,
    onTelemetryChange,
  ]);

  const points = config.points || [];
  const nextHiddenPoint =
    config.hide_markers && hiddenPicks.length < points.length
      ? points[hiddenPicks.length]
      : null;

  const handleVisiblePointClick = (id: string) => {
    if (selectedIds.includes(id)) return;
    setSelectedIds((prev) => [...prev, id]);
  };

  const handle3DSurfacePick = (pos: Position3D) => {
    if (!config.hide_markers || !nextHiddenPoint) return;
    setHiddenPicks((prev) => [
      ...prev,
      { point_id: nextHiddenPoint.id, position3D: pos },
    ]);
  };

  const handle2DSurfaceClick = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!config.hide_markers || !nextHiddenPoint || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const w = config.image_width || 800;
    const h = config.image_height || 600;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * w);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * h);
    setHiddenPicks((prev) => [
      ...prev,
      { point_id: nextHiddenPoint.id, x, y },
    ]);
  };

  const markers3D = useMemo<Model3DMarker[]>(() => {
    if (config.interaction_type === "hotspot-sequence") {
      if (config.hide_markers) {
        return hiddenPicks
          .filter((p) => p.position3D)
          .map((p, idx) => ({
            id: p.point_id,
            label: String(idx + 1),
            position3D: p.position3D,
            number: String(idx + 1),
            tone: "selected",
          }));
      }
      return points
        .filter((p) => p.position3D && p.position3D.length === 3)
        .map((p) => {
          const orderIdx = selectedIds.indexOf(p.id);
          return {
            id: p.id,
            label: p.label,
            position3D: p.position3D,
            number: orderIdx >= 0 ? String(orderIdx + 1) : "•",
            tone: orderIdx >= 0 ? "selected" : "idle",
          };
        });
    }

    if (config.interaction_type === "sequence") {
      return (config.sequence_anchors || [])
        .filter((a) => a.position3D && a.position3D.length === 3)
        .map((a) => {
          const rank = orderedSteps.findIndex((s) => s.id === a.step_id);
          return {
            id: a.step_id,
            label: String(rank + 1),
            position3D: a.position3D,
            number: rank >= 0 ? String(rank + 1) : "•",
            tone: "anchor",
          };
        });
    }
    return [];
  }, [config, points, selectedIds, hiddenPicks, orderedSteps]);

  const moveStep = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= orderedSteps.length) return;
    const copy = [...orderedSteps];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setOrderedSteps(copy);
  };

  const toggleRegion = (id: string) => {
    setSelectedRegions((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  };

  const imgW = config.image_width || 800;
  const imgH = config.image_height || 600;
  const radius = Math.max(Math.min(imgW, imgH) * 0.024, 11);

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <p className="text-sm font-semibold text-slate-900">{config.prompt}</p>
        {config.interaction_type === "hotspot-sequence" && (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                config.hide_markers
                  ? setHiddenPicks((prev) => prev.slice(0, -1))
                  : setSelectedIds((prev) => prev.slice(0, -1))
              }
              disabled={config.hide_markers ? hiddenPicks.length === 0 : selectedIds.length === 0}
              className="h-7 rounded-none px-2 text-xs gap-1 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Hoàn tác
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedIds([]);
                setHiddenPicks([]);
              }}
              className="h-7 rounded-none px-2 text-xs gap-1 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Làm lại
            </Button>
          </div>
        )}
      </div>

      {config.interaction_type === "hotspot-sequence" && config.hide_markers && (
        <div className="border-b border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-[#0A3268]">
          {nextHiddenPoint
            ? `Bước ${hiddenPicks.length + 1}/${points.length}: Chọn vị trí "${nextHiddenPoint.label}" trên mô hình`
            : `Đã chọn đủ ${points.length}/${points.length} vị trí`}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {config.interaction_type === "audio-count" ? (
          <div className="mx-auto flex max-w-md flex-col items-center justify-center space-y-5 py-12">
            <div className="flex h-14 w-14 items-center justify-center bg-blue-50 text-[#0A3268] border border-blue-200">
              <Volume2 className="h-7 w-7" />
            </div>
            {config.audio_url && (
              <audio
                controls
                src={config.audio_url}
                onCanPlay={fireReadyOnce}
                className="w-full"
              />
            )}
            <div className="w-full space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Nhập số nhịp đếm được
              </label>
              <Input
                type="number"
                min={0}
                value={audioCount}
                onChange={(e) => setAudioCount(e.target.value)}
                placeholder="Nhập số nguyên..."
                className="rounded-none text-base font-semibold"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {config.visual_url && config.media_mode === "MODEL_3D" && (
              <Model3DCanvas
                src={config.visual_url}
                markers={markers3D}
                placementEnabled={Boolean(config.hide_markers && nextHiddenPoint)}
                onSurfacePick={handle3DSurfacePick}
                onMarkerClick={
                  config.interaction_type === "hotspot-sequence" && !config.hide_markers
                    ? handleVisiblePointClick
                    : undefined
                }
                onReady={fireReadyOnce}
                className="h-[460px]"
              />
            )}

            {config.visual_url && config.media_mode === "IMAGE_2D" && (
              <div className="flex justify-center border border-slate-200 bg-slate-50 p-3">
                <div
                  className="relative w-full max-w-[680px]"
                  style={{ aspectRatio: `${imgW} / ${imgH}` }}
                >
                  <img
                    src={config.visual_url}
                    alt="Hình ảnh trạm thi"
                    draggable={false}
                    onLoad={fireReadyOnce}
                    className="h-full w-full select-none object-contain"
                  />
                  <svg
                    ref={svgRef}
                    viewBox={`0 0 ${imgW} ${imgH}`}
                    onPointerDown={handle2DSurfaceClick}
                    className={`absolute inset-0 h-full w-full ${
                      config.hide_markers && nextHiddenPoint ? "cursor-crosshair" : ""
                    }`}
                  >
                    {config.interaction_type === "image-region" &&
                      (config.regions || []).map((reg, idx) => {
                        const isSelected = selectedRegions.includes(reg.id);
                        return (
                          <g
                            key={reg.id}
                            onClick={() => toggleRegion(reg.id)}
                            className="cursor-pointer"
                          >
                            <polygon
                              points={reg.vertices.map(([x, y]) => `${x},${y}`).join(" ")}
                              fill={
                                isSelected
                                  ? "rgba(29, 78, 216, 0.32)"
                                  : "rgba(15, 23, 42, 0.08)"
                              }
                              stroke={isSelected ? "#1D4ED8" : "#64748B"}
                              strokeWidth={Math.max(imgW * 0.004, 2)}
                            />
                            {reg.vertices[0] && (
                              <text
                                x={reg.vertices[0][0] + 6}
                                y={reg.vertices[0][1] + radius}
                                fill="#0f172a"
                                fontSize={radius}
                                fontWeight={700}
                              >
                                {idx + 1}
                              </text>
                            )}
                          </g>
                        );
                      })}

                    {config.interaction_type === "hotspot-sequence" &&
                      !config.hide_markers &&
                      points.map((pt) => {
                        const orderIdx = selectedIds.indexOf(pt.id);
                        return (
                          <g
                            key={pt.id}
                            onClick={() => handleVisiblePointClick(pt.id)}
                            className="cursor-pointer"
                          >
                            <circle
                              cx={pt.x || 0}
                              cy={pt.y || 0}
                              r={radius}
                              fill={orderIdx >= 0 ? "#1D4ED8" : "#0A3268"}
                              stroke="#ffffff"
                              strokeWidth={2}
                            />
                            <text
                              x={pt.x || 0}
                              y={pt.y || 0}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fill="#ffffff"
                              fontSize={radius * 0.9}
                              fontWeight={700}
                            >
                              {orderIdx >= 0 ? orderIdx + 1 : "•"}
                            </text>
                          </g>
                        );
                      })}

                    {config.interaction_type === "hotspot-sequence" &&
                      config.hide_markers &&
                      hiddenPicks.map((pk, idx) => (
                        <g key={`${pk.point_id}-${idx}`}>
                          <circle
                            cx={pk.x || 0}
                            cy={pk.y || 0}
                            r={radius}
                            fill="#1D4ED8"
                            stroke="#ffffff"
                            strokeWidth={2}
                          />
                          <text
                            x={pk.x || 0}
                            y={pk.y || 0}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#ffffff"
                            fontSize={radius * 0.9}
                            fontWeight={700}
                          >
                            {idx + 1}
                          </text>
                        </g>
                      ))}

                    {config.interaction_type === "sequence" &&
                      (config.sequence_anchors || []).map((a) => {
                        const rank = orderedSteps.findIndex((s) => s.id === a.step_id);
                        return (
                          <g key={a.step_id}>
                            <circle
                              cx={a.x}
                              cy={a.y}
                              r={radius}
                              fill="#D97706"
                              stroke="#ffffff"
                              strokeWidth={2}
                            />
                            <text
                              x={a.x}
                              y={a.y}
                              textAnchor="middle"
                              dominantBaseline="central"
                              fill="#ffffff"
                              fontSize={radius * 0.9}
                              fontWeight={700}
                            >
                              {rank >= 0 ? rank + 1 : "•"}
                            </text>
                          </g>
                        );
                      })}
                  </svg>
                </div>
              </div>
            )}

            {config.interaction_type === "hotspot-sequence" && !config.hide_markers && (
              <div className="flex flex-wrap gap-2">
                {points.map((pt) => {
                  const idx = selectedIds.indexOf(pt.id);
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      disabled={idx >= 0}
                      onClick={() => handleVisiblePointClick(pt.id)}
                      className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        idx >= 0
                          ? "border-blue-600 bg-blue-50 text-blue-800"
                          : "border-slate-200 bg-white text-slate-700 hover:border-[#0A3268]"
                      }`}
                    >
                      <span className="font-bold">{idx >= 0 ? idx + 1 : "•"}</span>
                      <span>{pt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {config.interaction_type === "sequence" && (
              <div className="space-y-2">
                {orderedSteps.map((step, idx) => (
                  <div
                    key={step.id}
                    className="flex items-center justify-between gap-3 border border-slate-200 bg-white px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 text-sm text-slate-800">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-[#0A3268] text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <span>{step.text}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={idx === 0}
                        onClick={() => moveStep(idx, -1)}
                        className="h-7 w-7 rounded-none p-0 cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={idx === orderedSteps.length - 1}
                        onClick={() => moveStep(idx, 1)}
                        className="h-7 w-7 rounded-none p-0 cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {config.interaction_type === "image-region" && (
              <p className="text-xs font-medium text-slate-600">
                Đã chọn {selectedRegions.length} vùng trên ảnh.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
