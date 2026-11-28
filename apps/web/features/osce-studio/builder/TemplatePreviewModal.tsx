"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Eye, Loader2, RotateCcw, X, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { fetchTemplateStation } from "../services/studio.api";
import type { TemplateConfig } from "../types/studio.types";
import {
  TemplateStationPlayer,
  type ExamTemplateConfig,
} from "../player/TemplateStationPlayer";

export interface TemplatePreviewDraft {
  title: string;
  station_code?: string;
  specialty?: string;
  time_limit?: number;
  instruction?: string;
  visual_url?: string;
  audio_url?: string;
  template_config: TemplateConfig;
}

interface TemplatePreviewModalProps {
  open: boolean;
  onClose: () => void;
  stationId?: string | null;
  draft?: TemplatePreviewDraft | null;
}

interface PreviewCheckResult {
  passed: boolean;
  score: number;
  maxScore: number;
  summary: string;
}

function evaluatePreviewLocally(
  cfg: TemplateConfig,
  telemetry: Record<string, any>
): PreviewCheckResult {
  const maxScore = cfg.practice_max_score || 6;

  if (cfg.interaction_type === "hotspot-sequence") {
    const pts = cfg.points || [];
    const expectedOrder = cfg.correct_order_ids?.length
      ? cfg.correct_order_ids
      : pts.map((p) => p.id);

    if (cfg.hide_markers) {
      const picks: Array<{ point_id: string; position3D?: number[]; x?: number; y?: number }> =
        telemetry.picks || [];
      let matched = 0;
      pts.forEach((pt, idx) => {
        const pick = picks[idx];
        if (!pick) return;
        if (cfg.media_mode === "MODEL_3D" && pt.position3D && pick.position3D) {
          const dist = Math.hypot(
            pt.position3D[0] - pick.position3D[0],
            pt.position3D[1] - pick.position3D[1],
            pt.position3D[2] - pick.position3D[2]
          );
          if (dist <= (pt.tolerance_radius_m || 0.03) * 1.5) matched += 1;
        } else if (pick.x !== undefined && pick.y !== undefined) {
          const dist = Math.hypot(pt.x - pick.x, pt.y - pick.y);
          if (dist <= (pt.tolerance_radius_px || 24)) matched += 1;
        }
      });
      const ratio = pts.length > 0 ? matched / pts.length : 0;
      const score = Number((ratio * maxScore).toFixed(2));
      return {
        passed: matched === pts.length && pts.length > 0,
        score,
        maxScore,
        summary: `Định vị chính xác ${matched}/${pts.length} mốc giải phẫu.`,
      };
    }

    const selected: string[] = telemetry.selected_ids || [];
    let correctCount = 0;
    expectedOrder.forEach((id, idx) => {
      if (selected[idx] === id) correctCount += 1;
    });
    const ratio = expectedOrder.length > 0 ? correctCount / expectedOrder.length : 0;
    return {
      passed: correctCount === expectedOrder.length && expectedOrder.length > 0,
      score: Number((ratio * maxScore).toFixed(2)),
      maxScore,
      summary: `Chọn đúng thứ tự ${correctCount}/${expectedOrder.length} mốc giải phẫu.`,
    };
  }

  if (cfg.interaction_type === "sequence") {
    const expected = cfg.correct_order_ids?.length
      ? cfg.correct_order_ids
      : (cfg.sequence_items || []).map((s) => s.id);
    const submitted: string[] = telemetry.submitted_order || [];
    let correctCount = 0;
    expected.forEach((id, idx) => {
      if (submitted[idx] === id) correctCount += 1;
    });
    const ratio = expected.length > 0 ? correctCount / expected.length : 0;
    return {
      passed: correctCount === expected.length && expected.length > 0,
      score: Number((ratio * maxScore).toFixed(2)),
      maxScore,
      summary: `Đúng vị trí ${correctCount}/${expected.length} bước quy trình.`,
    };
  }

  if (cfg.interaction_type === "image-region") {
    const expected = new Set(cfg.correct_region_ids || []);
    const selected = new Set<string>(telemetry.selected_region_ids || []);
    let tp = 0;
    let fp = 0;
    selected.forEach((id) => {
      if (expected.has(id)) tp += 1;
      else fp += 1;
    });
    const rawRatio = expected.size > 0 ? Math.max(0, (tp - fp * 0.5) / expected.size) : 0;
    return {
      passed: tp === expected.size && fp === 0 && expected.size > 0,
      score: Number((rawRatio * maxScore).toFixed(2)),
      maxScore,
      summary: `Chọn đúng ${tp}/${expected.size} vùng mục tiêu${
        fp > 0 ? ` (chọn dư ${fp} vùng sai)` : ""
      }.`,
    };
  }

  const submittedCount = telemetry.count;
  const expectedCount = cfg.expected_count ?? 0;
  const tolerance = cfg.count_tolerance ?? 0;
  if (submittedCount === null || submittedCount === undefined || Number.isNaN(Number(submittedCount))) {
    return {
      passed: false,
      score: 0,
      maxScore,
      summary: "Chưa nhập hoặc đếm số nhịp nào.",
    };
  }
  const diff = Math.abs(Number(submittedCount) - expectedCount);
  const ok = diff <= tolerance;
  return {
    passed: ok,
    score: ok ? maxScore : 0,
    maxScore,
    summary: ok
      ? `Bạn đếm ${submittedCount} nhịp — nằm trong ngưỡng đáp án (${expectedCount} ± ${tolerance}).`
      : `Bạn đếm ${submittedCount} nhịp — đáp án chuẩn là ${expectedCount} (± ${tolerance}).`,
  };
}

export function TemplatePreviewModal({
  open,
  onClose,
  stationId = null,
  draft = null,
}: TemplatePreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loadedData, setLoadedData] = useState<TemplatePreviewDraft | null>(null);
  const [telemetry, setTelemetry] = useState<Record<string, any>>({});
  const [checkResult, setCheckResult] = useState<PreviewCheckResult | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    if (!open) {
      setCheckResult(null);
      setTelemetry({});
      setError("");
      return;
    }

    if (draft) {
      setLoadedData(draft);
      setError("");
      setLoading(false);
      return;
    }

    if (!stationId) return;
    let active = true;
    setLoading(true);
    setError("");
    fetchTemplateStation(stationId)
      .then((detail) => {
        if (!active) return;
        setLoadedData({
          title: detail.title,
          station_code: detail.station_code,
          specialty: detail.specialty,
          time_limit: detail.time_limit,
          instruction: detail.instruction,
          visual_url: detail.visual_url,
          audio_url: detail.audio_url,
          template_config: detail.template_config,
        });
      })
      .catch((err: any) => {
        if (active) setError(err?.message || "Không thể tải dữ liệu xem trước.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, stationId, draft]);

  const handleTelemetry = useCallback((payload: Record<string, any>) => {
    setTelemetry(payload);
  }, []);

  const examConfig = useMemo<ExamTemplateConfig | null>(() => {
    if (!loadedData) return null;
    const cfg = loadedData.template_config;
    return {
      media_mode: cfg.media_mode,
      visual_url: loadedData.visual_url,
      image_width: cfg.image_width,
      image_height: cfg.image_height,
      audio_url: loadedData.audio_url,
      interaction_type: cfg.interaction_type,
      hide_markers: cfg.hide_markers,
      prompt: cfg.prompt,
      points: cfg.points,
      sequence_items: cfg.sequence_items,
      sequence_anchors: cfg.sequence_anchors,
      regions: cfg.regions,
      correct_order_ids: cfg.correct_order_ids,
      correct_region_ids: cfg.correct_region_ids,
      duration_seconds: cfg.duration_seconds,
      practice_max_score: cfg.practice_max_score,
    };
  }, [loadedData]);

  const handleCheck = () => {
    if (!loadedData) return;
    setCheckResult(evaluatePreviewLocally(loadedData.template_config, telemetry));
  };

  const handleRetry = () => {
    setCheckResult(null);
    setTelemetry({});
    setResetSignal((prev) => prev + 1);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        showCloseButton={false}
        style={{ width: "95vw", maxWidth: "1360px", height: "90vh" }}
        className="max-w-[1360px] sm:max-w-none w-[95vw] h-[90vh] p-0 flex flex-col overflow-hidden rounded-none border border-slate-200 bg-white"
      >
        <DialogHeader className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-row items-center justify-between space-y-0 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#0A3268] text-white">
              <Eye className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-2">
                <span className="truncate">{loadedData?.title || "Xem trước trạm thi"}</span>
                {loadedData?.station_code && (
                  <Badge
                    variant="outline"
                    className="rounded-none font-mono text-[11px] text-[#0A3268] border-blue-200 bg-blue-50"
                  >
                    {loadedData.station_code}
                  </Badge>
                )}
                {loadedData?.specialty && (
                  <Badge variant="secondary" className="rounded-none text-[11px]">
                    {loadedData.specialty}
                  </Badge>
                )}
              </DialogTitle>
              <p className="text-xs text-slate-500">
                Chế độ chạy thử — kết quả chấm thử chỉ hiển thị tại đây và không lưu vào hệ thống thi.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRetry}
              className="rounded-none gap-1.5 text-xs cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Thử lại
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!loadedData || Boolean(checkResult)}
              onClick={handleCheck}
              className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 text-xs cursor-pointer"
            >
              Kiểm tra đáp án
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onClose}
              className="h-8 w-8 rounded-none p-0 text-slate-500 hover:bg-slate-200/70 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        {loadedData?.instruction && (
          <div className="border-b border-slate-200 bg-blue-50/50 px-5 py-2.5 text-xs text-slate-700 shrink-0">
            <span className="font-bold text-[#0A3268] mr-1.5">Tình huống:</span>
            {loadedData.instruction}
          </div>
        )}

        {checkResult && (
          <div
            className={`border-b px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0 ${
              checkResult.passed
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <div className="flex items-start gap-2.5 text-xs">
              {checkResult.passed ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              )}
              <div>
                <p className="font-bold">
                  Điểm chạy thử: {checkResult.score}/{checkResult.maxScore} — {checkResult.summary}
                </p>
                {loadedData?.template_config.answer_explanation && (
                  <p className="mt-0.5 text-slate-700">
                    Giải thích: {loadedData.template_config.answer_explanation}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-hidden">
          {loading ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-[#0A3268]" />
              <span>Đang tải trạm thi...</span>
            </div>
          ) : error ? (
            <div className="flex h-full items-center justify-center p-6 text-sm text-rose-600">
              {error}
            </div>
          ) : examConfig ? (
            <TemplateStationPlayer
              config={examConfig}
              onTelemetryChange={handleTelemetry}
              revealed={Boolean(checkResult)}
              resetSignal={resetSignal}
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
