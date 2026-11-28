"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Model3DCanvas } from "../canvas/Model3DCanvas";
import type { Model3DMarker, Position3D } from "../types/studio.types";
import {
  HotspotOverlay2D,
  HotspotSidePanel,
  type HiddenPickItem,
} from "./interactions/HotspotSequenceInteraction";
import { SequenceOverlay2D, SequenceSidePanel } from "./interactions/SequenceInteraction";
import {
  ImageRegionOverlay2D,
  ImageRegionSidePanel,
} from "./interactions/ImageRegionInteraction";
import { AudioCountInteraction } from "./interactions/AudioCountInteraction";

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
    label?: string;
    vertices: [number, number][];
  }>;
  correct_order_ids?: string[];
  correct_region_ids?: string[];
  duration_seconds?: number | null;
  practice_max_score?: number;
}

interface TemplateStationPlayerProps {
  config: ExamTemplateConfig;
  onTelemetryChange: (payload: Record<string, any>) => void;
  onReady?: () => void;
  revealed?: boolean;
  resetSignal?: number;
}

export function TemplateStationPlayer({
  config,
  onTelemetryChange,
  onReady,
  revealed = false,
  resetSignal = 0,
}: TemplateStationPlayerProps) {
  const readyFiredRef = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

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

    if (
      config.media_mode === "AUDIO_ONLY" ||
      !config.visual_url ||
      (config.media_mode === "IMAGE_2D" && imgRef.current?.complete)
    ) {
      fireReadyOnce();
    }
  }, [config, resetSignal]);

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
    if (revealed || selectedIds.includes(id)) return;
    setSelectedIds((prev) => [...prev, id]);
  };

  const handle3DSurfacePick = (pos: Position3D) => {
    if (revealed || !config.hide_markers || !nextHiddenPoint) return;
    setHiddenPicks((prev) => [...prev, { point_id: nextHiddenPoint.id, position3D: pos }]);
  };

  const handle2DSurfaceClick = (e: React.PointerEvent<SVGSVGElement>) => {
    if (revealed || !config.hide_markers || !nextHiddenPoint || !svgRef.current) return;
    const svg = svgRef.current;
    const w = config.image_width || 800;
    const h = config.image_height || 600;
    const ctm = svg.getScreenCTM();
    let x = 0;
    let y = 0;
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const local = pt.matrixTransform(ctm.inverse());
      x = Math.round(Math.max(0, Math.min(w, local.x)));
      y = Math.round(Math.max(0, Math.min(h, local.y)));
    } else {
      const rect = svg.getBoundingClientRect();
      x = Math.round(((e.clientX - rect.left) / rect.width) * w);
      y = Math.round(((e.clientY - rect.top) / rect.height) * h);
    }
    setHiddenPicks((prev) => [...prev, { point_id: nextHiddenPoint.id, x, y }]);
  };

  const markers3D = useMemo<Model3DMarker[]>(() => {
    if (config.interaction_type === "hotspot-sequence") {
      if (config.hide_markers) {
        const pickedMarkers: Model3DMarker[] = hiddenPicks
          .filter((p) => p.position3D)
          .map((p, idx) => ({
            id: p.point_id,
            label: String(idx + 1),
            position3D: p.position3D,
            number: String(idx + 1),
            tone: "selected",
          }));
        if (revealed) {
          points
            .filter((pt) => pt.position3D && pt.position3D.length === 3)
            .forEach((pt, idx) => {
              pickedMarkers.push({
                id: `expected-${pt.id}`,
                label: pt.label,
                position3D: pt.position3D,
                number: String(idx + 1),
                tone: "correct",
              });
            });
        }
        return pickedMarkers;
      }

      const correctOrder = config.correct_order_ids || points.map((p) => p.id);
      return points
        .filter((p) => p.position3D && p.position3D.length === 3)
        .map((p) => {
          const orderIdx = selectedIds.indexOf(p.id);
          const expectedIdx = correctOrder.indexOf(p.id);
          let tone: Model3DMarker["tone"] = orderIdx >= 0 ? "selected" : "idle";
          if (revealed && orderIdx >= 0) {
            tone = orderIdx === expectedIdx ? "correct" : "incorrect";
          }
          return {
            id: p.id,
            label: p.label,
            position3D: p.position3D,
            number:
              revealed && expectedIdx >= 0
                ? String(expectedIdx + 1)
                : orderIdx >= 0
                ? String(orderIdx + 1)
                : "•",
            tone,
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
  }, [config, points, selectedIds, hiddenPicks, orderedSteps, revealed]);

  const toggleRegion = (id: string) => {
    if (revealed) return;
    setSelectedRegions((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]
    );
  };

  const imgW = config.image_width || 800;
  const imgH = config.image_height || 600;
  const radius = Math.max(Math.min(imgW, imgH) * 0.024, 11);

  const hasVisualStage = Boolean(
    config.visual_url &&
      (config.media_mode === "MODEL_3D" || config.media_mode === "IMAGE_2D")
  );

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <p className="text-sm font-semibold text-slate-900">{config.prompt}</p>
        {config.interaction_type === "hotspot-sequence" && !revealed && (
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

      {config.interaction_type === "hotspot-sequence" && config.hide_markers && !revealed && (
        <div className="border-b border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-[#0A3268]">
          {nextHiddenPoint
            ? `Bước ${hiddenPicks.length + 1}/${points.length}: Chọn vị trí "${nextHiddenPoint.label}" trên mô hình`
            : `Đã chọn đủ ${points.length}/${points.length} vị trí`}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {config.interaction_type === "audio-count" ? (
          <AudioCountInteraction
            audioUrl={config.audio_url}
            durationSeconds={config.duration_seconds}
            countValue={audioCount}
            locked={revealed}
            onCountChange={setAudioCount}
            onReady={fireReadyOnce}
          />
        ) : (
          <div
            className={
              hasVisualStage
                ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,0.85fr)] gap-4 items-start"
                : "max-w-2xl mx-auto"
            }
          >
            {hasVisualStage && (
              <div>
                {config.media_mode === "MODEL_3D" && config.visual_url && (
                  <Model3DCanvas
                    src={config.visual_url}
                    markers={markers3D}
                    placementEnabled={Boolean(!revealed && config.hide_markers && nextHiddenPoint)}
                    onSurfacePick={handle3DSurfacePick}
                    onMarkerClick={
                      !revealed &&
                      config.interaction_type === "hotspot-sequence" &&
                      !config.hide_markers
                        ? handleVisiblePointClick
                        : undefined
                    }
                    onReady={fireReadyOnce}
                    className="h-[460px]"
                  />
                )}

                {config.media_mode === "IMAGE_2D" && config.visual_url && (
                  <div className="flex justify-center border border-slate-200 bg-[#f4f6f2] p-3">
                    <div
                      className="relative w-full max-w-[680px]"
                      style={{ aspectRatio: `${imgW} / ${imgH}` }}
                    >
                      <img
                        ref={imgRef}
                        src={config.visual_url}
                        alt="Hình ảnh trạm thi"
                        draggable={false}
                        onLoad={fireReadyOnce}
                        onError={fireReadyOnce}
                        className="h-full w-full select-none object-contain"
                      />
                      <svg
                        ref={svgRef}
                        viewBox={`0 0 ${imgW} ${imgH}`}
                        preserveAspectRatio="xMidYMid meet"
                        onPointerDown={handle2DSurfaceClick}
                        className={`absolute inset-0 h-full w-full ${
                          !revealed && config.hide_markers && nextHiddenPoint
                            ? "cursor-crosshair"
                            : ""
                        }`}
                      >
                        {config.interaction_type === "hotspot-sequence" && (
                          <HotspotOverlay2D
                            points={points}
                            selectedIds={selectedIds}
                            hiddenPicks={hiddenPicks}
                            hideMarkers={Boolean(config.hide_markers)}
                            radius={radius}
                            revealed={revealed}
                            correctOrderIds={
                              config.correct_order_ids || points.map((p) => p.id)
                            }
                            onVisiblePointClick={handleVisiblePointClick}
                          />
                        )}

                        {config.interaction_type === "sequence" && (
                          <SequenceOverlay2D
                            anchors={config.sequence_anchors || []}
                            orderedSteps={orderedSteps}
                            radius={radius}
                          />
                        )}

                        {config.interaction_type === "image-region" && (
                          <ImageRegionOverlay2D
                            regions={config.regions || []}
                            selectedRegions={selectedRegions}
                            correctRegionIds={config.correct_region_ids || []}
                            revealed={revealed}
                            imgW={imgW}
                            radius={radius}
                            onToggleRegion={toggleRegion}
                          />
                        )}
                      </svg>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="border border-slate-200 bg-white p-4">
              {config.interaction_type === "hotspot-sequence" && (
                <HotspotSidePanel
                  points={points}
                  selectedIds={selectedIds}
                  hiddenPicks={hiddenPicks}
                  hideMarkers={Boolean(config.hide_markers)}
                  revealed={revealed}
                  onVisiblePointClick={handleVisiblePointClick}
                />
              )}

              {config.interaction_type === "sequence" && (
                <SequenceSidePanel
                  orderedSteps={orderedSteps}
                  locked={revealed}
                  onReorder={setOrderedSteps}
                />
              )}

              {config.interaction_type === "image-region" && (
                <ImageRegionSidePanel
                  regions={config.regions || []}
                  selectedRegions={selectedRegions}
                  correctRegionIds={config.correct_region_ids || []}
                  revealed={revealed}
                  onToggleRegion={toggleRegion}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
