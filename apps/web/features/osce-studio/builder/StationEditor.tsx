"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  FolderOpen,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Model3DCanvas } from "../canvas/Model3DCanvas";
import { Canvas2DEditor } from "../canvas/Canvas2DEditor";
import { AssetLibraryModal } from "./AssetLibraryModal";
import { CreateStationBankModal } from "./CreateStationBankModal";
import { StationReasoningEditor } from "./StationReasoningEditor";
import {
  createTemplateStation,
  fetchTemplateStation,
  updateTemplateStation,
  uploadStationOwnedAsset,
} from "../services/studio.api";
import type {
  LibraryAssetItem,
  MediaMode,
  Model3DMarker,
  Position3D,
  ReasoningQuestionDraft,
  SequenceStepItem,
  StationBankItem,
  TemplateAnchorItem,
  TemplateInteractionType,
  TemplatePointItem,
  TemplateRegionItem,
} from "../types/studio.types";

const SPECIALTIES = [
  "Nội khoa",
  "Ngoại khoa",
  "Hồi sức Cấp cứu",
  "Tim mạch",
  "Hô hấp",
  "Chấn thương chỉnh hình",
  "Nhi khoa",
  "Sản phụ khoa",
  "Điều dưỡng",
];

const INTERACTION_OPTIONS: { value: TemplateInteractionType; label: string }[] = [
  { value: "hotspot-sequence", label: "Chạm mốc theo thứ tự" },
  { value: "sequence", label: "Sắp xếp các bước" },
  { value: "image-region", label: "Chọn vùng trên ảnh" },
  { value: "audio-count", label: "Nghe và đếm nhịp" },
];

interface StationEditorProps {
  banks: StationBankItem[];
  editingStationId?: string | null;
  onBankCreated: (bank: StationBankItem) => void;
  onSaved: () => void;
  onCancelEdit?: () => void;
}

export function StationEditor({
  banks,
  editingStationId = null,
  onBankCreated,
  onSaved,
  onCancelEdit,
}: StationEditorProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [stationBankId, setStationBankId] = useState("");
  const [stationCode, setStationCode] = useState("");
  const [title, setTitle] = useState("");
  const [specialty, setSpecialty] = useState("Tim mạch");
  const [timeLimit, setTimeLimit] = useState(240);
  const [instruction, setInstruction] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("INACTIVE");

  const [mediaMode, setMediaMode] = useState<MediaMode>("MODEL_3D");
  const [visualAssetId, setVisualAssetId] = useState<string | null>(null);
  const [visualUrl, setVisualUrl] = useState("");
  const [imageWidth, setImageWidth] = useState(800);
  const [imageHeight, setImageHeight] = useState(600);
  const [audioAssetId, setAudioAssetId] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState("");

  const [interactionType, setInteractionType] =
    useState<TemplateInteractionType>("hotspot-sequence");
  const [hideMarkers, setHideMarkers] = useState(false);
  const [prompt, setPrompt] = useState("Thực hiện thao tác theo đúng yêu cầu.");
  const [practiceMaxScore, setPracticeMaxScore] = useState(6);
  const [answerExplanation, setAnswerExplanation] = useState("");

  const [points, setPoints] = useState<TemplatePointItem[]>([]);
  const [sequenceItems, setSequenceItems] = useState<SequenceStepItem[]>([
    { id: "step-1", text: "Bước 1" },
    { id: "step-2", text: "Bước 2" },
  ]);
  const [sequenceAnchors, setSequenceAnchors] = useState<TemplateAnchorItem[]>([]);
  const [regions, setRegions] = useState<TemplateRegionItem[]>([]);
  const [correctRegionIds, setCorrectRegionIds] = useState<string[]>([]);
  const [expectedCount, setExpectedCount] = useState(72);
  const [countTolerance, setCountTolerance] = useState(4);
  const [durationSeconds, setDurationSeconds] = useState(30);

  const [reasoningQuestions, setReasoningQuestions] = useState<ReasoningQuestionDraft[]>([]);
  const [activePlacementId, setActivePlacementId] = useState<string | null>(null);

  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [bankModalOpen, setBankModalOpen] = useState(false);

  useEffect(() => {
    if (!stationBankId && banks.length > 0 && !editingStationId) {
      setStationBankId(banks[0]._id);
    }
  }, [banks, stationBankId, editingStationId]);

  useEffect(() => {
    if (!editingStationId) return;
    let active = true;
    setLoadingDetail(true);
    fetchTemplateStation(editingStationId)
      .then((detail) => {
        if (!active) return;
        setStationBankId(detail.station_bank_id);
        setStationCode(detail.station_code);
        setTitle(detail.title);
        setSpecialty(detail.specialty);
        setTimeLimit(detail.time_limit);
        setInstruction(detail.instruction || "");
        setStatus(detail.status === "ACTIVE" ? "ACTIVE" : "INACTIVE");

        const cfg = detail.template_config;
        setMediaMode(cfg.media_mode);
        setVisualAssetId(cfg.visual_asset_id || null);
        setVisualUrl(detail.visual_url || "");
        setImageWidth(cfg.image_width || 800);
        setImageHeight(cfg.image_height || 600);
        setAudioAssetId(cfg.audio_asset_id || null);
        setAudioUrl(detail.audio_url || "");
        setInteractionType(cfg.interaction_type);
        setHideMarkers(Boolean(cfg.hide_markers));
        setPrompt(cfg.prompt || "");
        setPracticeMaxScore(cfg.practice_max_score ?? 6);
        setAnswerExplanation(cfg.answer_explanation || "");
        setPoints(cfg.points || []);
        setSequenceItems(
          cfg.sequence_items?.length
            ? cfg.sequence_items
            : [
                { id: "step-1", text: "Bước 1" },
                { id: "step-2", text: "Bước 2" },
              ]
        );
        setSequenceAnchors(cfg.sequence_anchors || []);
        setRegions(cfg.regions || []);
        setCorrectRegionIds(cfg.correct_region_ids || []);
        setExpectedCount(cfg.expected_count ?? 72);
        setCountTolerance(cfg.count_tolerance ?? 4);
        setDurationSeconds(cfg.duration_seconds ?? 30);
        setReasoningQuestions(detail.reasoning_questions || []);
      })
      .catch((err: any) => {
        toast.error(err?.message || "Không thể tải thông tin trạm thi.");
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [editingStationId]);

  const handleSelectLibraryAsset = (asset: LibraryAssetItem) => {
    if (asset.media_type === "AUDIO") {
      setAudioAssetId(asset.id);
      setAudioUrl(asset.url);
      if (interactionType === "audio-count") {
        setMediaMode("AUDIO_ONLY");
      }
      return;
    }
    setVisualAssetId(asset.id);
    setVisualUrl(asset.url);
    if (asset.media_type === "MODEL_3D") {
      setMediaMode("MODEL_3D");
      if (interactionType === "image-region") {
        setInteractionType("hotspot-sequence");
      }
    } else {
      setMediaMode("IMAGE_2D");
    }
  };

  const handleUploadDirectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingFile(true);
    try {
      const res = await uploadStationOwnedAsset(file, stationCode || undefined);
      if (res.media_type === "AUDIO") {
        setAudioAssetId(res.asset_id);
        setAudioUrl(res.preview_url);
        if (interactionType === "audio-count") {
          setMediaMode("AUDIO_ONLY");
        }
      } else if (res.media_type === "MODEL_3D") {
        setVisualAssetId(res.asset_id);
        setVisualUrl(res.preview_url);
        setMediaMode("MODEL_3D");
        if (interactionType === "image-region") {
          setInteractionType("hotspot-sequence");
        }
      } else {
        setVisualAssetId(res.asset_id);
        setVisualUrl(res.preview_url);
        setMediaMode("IMAGE_2D");
      }
      toast.success("Đã tải tệp lên thành công.");
    } catch (err: any) {
      toast.error(err?.message || "Tải tệp lên thất bại.");
    } finally {
      setUploadingFile(false);
    }
  };

  const addPoint = () => {
    const id = `pt-${Date.now()}`;
    const nextPt: TemplatePointItem = {
      id,
      label: `Mốc ${points.length + 1}`,
      x: Math.round(imageWidth / 2),
      y: Math.round(imageHeight / 2),
      position3D: null,
      tolerance_radius_m: 0.03,
      tolerance_radius_px: 24,
    };
    setPoints((prev) => [...prev, nextPt]);
    setActivePlacementId(id);
  };

  const movePoint = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= points.length) return;
    const copy = [...points];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setPoints(copy);
  };

  const handle3DSurfacePick = (pos: Position3D) => {
    if (!activePlacementId) return;
    if (interactionType === "hotspot-sequence") {
      setPoints((prev) =>
        prev.map((p) => (p.id === activePlacementId ? { ...p, position3D: pos } : p))
      );
    } else if (interactionType === "sequence") {
      setSequenceAnchors((prev) => {
        const exists = prev.some((a) => a.step_id === activePlacementId);
        if (exists) {
          return prev.map((a) =>
            a.step_id === activePlacementId ? { ...a, position3D: pos } : a
          );
        }
        return [...prev, { step_id: activePlacementId, x: 0, y: 0, position3D: pos }];
      });
    }
    setActivePlacementId(null);
  };

  const handle2DPlacePoint = (x: number, y: number) => {
    if (!activePlacementId) return;
    if (interactionType === "hotspot-sequence") {
      setPoints((prev) =>
        prev.map((p) => (p.id === activePlacementId ? { ...p, x, y } : p))
      );
    } else if (interactionType === "sequence") {
      setSequenceAnchors((prev) => {
        const exists = prev.some((a) => a.step_id === activePlacementId);
        if (exists) {
          return prev.map((a) => (a.step_id === activePlacementId ? { ...a, x, y } : a));
        }
        return [...prev, { step_id: activePlacementId, x, y }];
      });
    }
    setActivePlacementId(null);
  };

  const handle2DMovePoint = (id: string, x: number, y: number) => {
    if (interactionType === "hotspot-sequence") {
      setPoints((prev) => prev.map((p) => (p.id === id ? { ...p, x, y } : p)));
    } else if (interactionType === "sequence") {
      setSequenceAnchors((prev) =>
        prev.map((a) => (a.step_id === id ? { ...a, x, y } : a))
      );
    }
  };

  const handleAddRegion = (vertices: [number, number][]) => {
    const id = `reg-${Date.now()}`;
    setRegions((prev) => [...prev, { id, label: `Vùng ${prev.length + 1}`, vertices }]);
    setCorrectRegionIds((prev) => [...prev, id]);
  };

  const markers3D = useMemo<Model3DMarker[]>(() => {
    if (interactionType === "hotspot-sequence") {
      return points
        .filter((p) => p.position3D && p.position3D.length === 3)
        .map((p, idx) => ({
          id: p.id,
          label: p.label,
          position3D: p.position3D,
          number: String(idx + 1),
          tone: activePlacementId === p.id ? "active" : "idle",
        }));
    }
    if (interactionType === "sequence") {
      return sequenceItems
        .map((item, idx) => {
          const anchor = sequenceAnchors.find((a) => a.step_id === item.id);
          if (!anchor?.position3D) return null;
          return {
            id: item.id,
            label: item.text,
            position3D: anchor.position3D,
            number: String(idx + 1),
            tone: activePlacementId === item.id ? "active" : "anchor",
          } as Model3DMarker;
        })
        .filter((x): x is Model3DMarker => Boolean(x));
    }
    return [];
  }, [interactionType, points, sequenceItems, sequenceAnchors, activePlacementId]);

  const validateStep1 = () => {
    if (!stationBankId) {
      toast.error("Vui lòng chọn hoặc tạo ngân hàng đề thi.");
      return false;
    }
    if (title.trim().length < 2) {
      toast.error("Vui lòng nhập tên trạm thi.");
      return false;
    }
    return true;
  };

  const validateStep2 = () => {
    if (interactionType === "hotspot-sequence") {
      if (!visualAssetId) {
        toast.error("Vui lòng chọn mô hình 3D hoặc hình ảnh cho trạm.");
        return false;
      }
      if (points.length === 0) {
        toast.error("Vui lòng thêm ít nhất 1 mốc thao tác.");
        return false;
      }
    }
    if (interactionType === "sequence" && sequenceItems.length < 2) {
      toast.error("Vui lòng tạo ít nhất 2 bước trình tự.");
      return false;
    }
    if (interactionType === "image-region") {
      if (mediaMode !== "IMAGE_2D" || !visualAssetId) {
        toast.error("Dạng chọn vùng yêu cầu hình ảnh 2D.");
        return false;
      }
      if (regions.length < 2 || correctRegionIds.length < 1) {
        toast.error("Vui lòng vẽ ít nhất 2 vùng và chọn ít nhất 1 vùng đáp án đúng.");
        return false;
      }
    }
    if (interactionType === "audio-count" && !audioAssetId) {
      toast.error("Vui lòng chọn hoặc tải tệp âm thanh.");
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!validateStep1() || !validateStep2()) return;
    setSaving(true);
    try {
      const correctOrderIds =
        interactionType === "hotspot-sequence"
          ? points.map((p) => p.id)
          : interactionType === "sequence"
            ? sequenceItems.map((s) => s.id)
            : [];

      const payload = {
        station_bank_id: stationBankId,
        station_code: stationCode.trim() || undefined,
        title: title.trim(),
        specialty,
        time_limit: timeLimit,
        instruction: instruction.trim() || undefined,
        status,
        template_config: {
          media_mode: interactionType === "audio-count" ? ("AUDIO_ONLY" as MediaMode) : mediaMode,
          visual_asset_id: interactionType === "audio-count" ? null : visualAssetId,
          image_width: mediaMode === "IMAGE_2D" ? imageWidth : null,
          image_height: mediaMode === "IMAGE_2D" ? imageHeight : null,
          audio_asset_id: audioAssetId,
          interaction_type: interactionType,
          hide_markers: hideMarkers,
          prompt: prompt.trim() || "Thực hiện thao tác theo đúng yêu cầu.",
          points,
          sequence_items: sequenceItems,
          sequence_anchors: sequenceAnchors,
          regions,
          correct_order_ids: correctOrderIds,
          correct_region_ids: correctRegionIds,
          expected_count: interactionType === "audio-count" ? expectedCount : null,
          count_tolerance: countTolerance,
          duration_seconds: interactionType === "audio-count" ? durationSeconds : null,
          answer_explanation: answerExplanation.trim() || null,
          practice_max_score: practiceMaxScore,
        },
        reasoning_questions: reasoningQuestions.filter((q) => q.question_content.trim()),
      };

      if (editingStationId) {
        const res = await updateTemplateStation(editingStationId, payload);
        toast.success(res.message || "Đã cập nhật trạm thi thành công.");
      } else {
        const res = await createTemplateStation(payload);
        toast.success(res.message || "Đã tạo trạm thi thành công.");
      }
      onSaved();
    } catch (err: any) {
      toast.error(err?.message || "Lưu trạm thi thất bại.");
    } finally {
      setSaving(false);
    }
  };

  if (loadingDetail) {
    return (
      <div className="flex items-center justify-center border border-slate-200 bg-white py-20 text-sm text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Đang tải cấu hình trạm...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-5 py-3.5">
        <div className="flex items-center gap-2 text-sm">
          {[
            { num: 1 as const, label: "1. Thông tin chung" },
            { num: 2 as const, label: "2. Thiết kế tương tác" },
            { num: 3 as const, label: "3. Biện luận & Lưu" },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => {
                if (s.num === 1 || (s.num === 2 && validateStep1()) || (s.num === 3 && validateStep1() && validateStep2())) {
                  setStep(s.num);
                }
              }}
              className={`px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                step === s.num
                  ? "bg-[#0A3268] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {editingStationId && onCancelEdit && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onCancelEdit}
            className="rounded-none text-xs cursor-pointer"
          >
            Hủy chỉnh sửa
          </Button>
        )}
      </div>

      {step === 1 && (
        <div className="border border-slate-200 bg-white p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Ngân hàng đề thi</label>
              <div className="flex gap-2">
                <select
                  value={stationBankId}
                  onChange={(e) => setStationBankId(e.target.value)}
                  className="h-9 flex-1 border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-[#0A3268] focus:outline-none"
                >
                  <option value="">-- Chọn ngân hàng --</option>
                  {banks.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.title} ({b.specialty} - {b.subject})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setBankModalOpen(true)}
                  className="rounded-none shrink-0 text-xs gap-1 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tạo mới
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Chuyên khoa</label>
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="h-9 w-full border border-slate-200 bg-white px-3 text-sm text-slate-800"
              >
                {SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Tên trạm thi</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ví dụ: Đặt điện cực ECG 12 chuyển đạo"
                className="rounded-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Mã trạm (tùy chọn)</label>
                <Input
                  value={stationCode}
                  onChange={(e) => setStationCode(e.target.value)}
                  placeholder="Tự động tạo nếu để trống"
                  disabled={Boolean(editingStationId)}
                  className="rounded-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Thời gian (giây)</label>
                <Input
                  type="number"
                  min={30}
                  max={3600}
                  value={timeLimit}
                  onChange={(e) => setTimeLimit(Number(e.target.value) || 240)}
                  className="rounded-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Tình huống & Y lệnh lâm sàng</label>
            <textarea
              rows={3}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Mô tả tình huống bệnh nhân và yêu cầu dành cho thí sinh..."
              className="w-full border border-slate-200 p-2.5 text-sm text-slate-900 focus:border-[#0A3268] focus:outline-none"
            />
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100">
            <Button
              type="button"
              onClick={() => validateStep1() && setStep(2)}
              className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 gap-1.5 cursor-pointer"
            >
              Tiếp tục
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 space-y-3 border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setLibraryModalOpen(true)}
                  className="rounded-none gap-1.5 text-xs cursor-pointer"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  Chọn từ kho tài nguyên
                </Button>

                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  {uploadingFile ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>Tải tệp lên</span>
                  <input
                    type="file"
                    accept=".glb,.png,.jpg,.jpeg,.webp,.wav,.mp3,.ogg"
                    className="hidden"
                    disabled={uploadingFile}
                    onChange={handleUploadDirectFile}
                  />
                </label>
              </div>

              {activePlacementId && (
                <span className="bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 border border-blue-200">
                  Bấm trực tiếp lên hình để ghim vị trí
                </span>
              )}
            </div>

            {interactionType === "audio-count" ? (
              <div className="flex flex-col items-center justify-center border border-slate-200 bg-slate-50 py-16 px-6 space-y-4">
                {audioUrl ? (
                  <audio controls src={audioUrl} className="w-full max-w-md" />
                ) : (
                  <p className="text-sm text-slate-500">
                    Chưa có tệp âm thanh. Hãy chọn từ kho hoặc tải lên.
                  </p>
                )}
              </div>
            ) : !visualUrl ? (
              <div className="flex h-[440px] flex-col items-center justify-center border border-dashed border-slate-300 bg-slate-50/70 text-center p-6">
                <p className="text-sm font-medium text-slate-700">
                  Chưa có mô hình 3D hoặc hình ảnh
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Chọn từ kho tài nguyên có sẵn hoặc tải tệp của bạn lên.
                </p>
              </div>
            ) : mediaMode === "MODEL_3D" ? (
              <Model3DCanvas
                src={visualUrl}
                markers={markers3D}
                placementEnabled={Boolean(activePlacementId)}
                onSurfacePick={handle3DSurfacePick}
                className="h-[480px]"
              />
            ) : (
              <Canvas2DEditor
                imageUrl={visualUrl}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                mode={
                  interactionType === "image-region"
                    ? "regions"
                    : interactionType === "sequence"
                      ? "anchors"
                      : "points"
                }
                points={points}
                anchors={sequenceAnchors}
                regions={regions}
                correctRegionIds={correctRegionIds}
                activePlacementId={activePlacementId}
                onPlacePoint={handle2DPlacePoint}
                onMovePoint={handle2DMovePoint}
                onAddRegion={handleAddRegion}
                onImageLoaded={(w, h) => {
                  setImageWidth(w);
                  setImageHeight(h);
                }}
              />
            )}
          </div>

          <div className="lg:col-span-4 space-y-4 border border-slate-200 bg-white p-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Dạng bài tập</label>
              <select
                value={interactionType}
                onChange={(e) => {
                  const next = e.target.value as TemplateInteractionType;
                  setInteractionType(next);
                  setActivePlacementId(null);
                  if (next === "image-region" && mediaMode === "MODEL_3D") {
                    setMediaMode("IMAGE_2D");
                    setVisualUrl("");
                    setVisualAssetId(null);
                  }
                }}
                className="h-9 w-full border border-slate-200 bg-white px-3 text-sm text-slate-800"
              >
                {INTERACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1">
                <label className="text-xs font-semibold text-slate-700">Hướng dẫn thao tác</label>
                <Input
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="rounded-none text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Điểm thực hành</label>
                <Input
                  type="number"
                  min={0}
                  max={10}
                  step={0.5}
                  value={practiceMaxScore}
                  onChange={(e) => setPracticeMaxScore(Number(e.target.value) || 0)}
                  className="rounded-none text-xs"
                />
              </div>
            </div>

            {interactionType === "hotspot-sequence" && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideMarkers}
                    onChange={(e) => setHideMarkers(e.target.checked)}
                    className="h-4 w-4 accent-[#0A3268]"
                  />
                  <span>Ẩn vị trí mốc khi thi (chấm theo độ chính xác)</span>
                </label>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Danh sách mốc ({points.length})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={addPoint}
                    className="h-7 rounded-none px-2 text-xs gap-1 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm mốc
                  </Button>
                </div>

                <div className="max-h-[290px] space-y-2 overflow-y-auto pr-1">
                  {points.map((pt, idx) => (
                    <div
                      key={pt.id}
                      className="space-y-1.5 border border-slate-200 bg-slate-50/50 p-2"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-[#0A3268] text-xs font-bold text-white">
                          {idx + 1}
                        </span>
                        <Input
                          value={pt.label}
                          onChange={(e) =>
                            setPoints((prev) =>
                              prev.map((p) =>
                                p.id === pt.id ? { ...p, label: e.target.value } : p
                              )
                            )
                          }
                          className="h-7 flex-1 rounded-none bg-white text-xs"
                        />
                        <button
                          type="button"
                          title="Ghim vị trí trên hình"
                          onClick={() =>
                            setActivePlacementId(activePlacementId === pt.id ? null : pt.id)
                          }
                          className={`p-1.5 border cursor-pointer ${
                            activePlacementId === pt.id
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <Crosshair className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => movePoint(idx, -1)}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === points.length - 1}
                          onClick={() => movePoint(idx, 1)}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPoints((prev) => prev.filter((p) => p.id !== pt.id))}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {hideMarkers && (
                        <div className="flex items-center justify-between text-[11px] text-slate-600 pl-7">
                          <span>Sai số cho phép ({mediaMode === "MODEL_3D" ? "cm" : "px"}):</span>
                          <input
                            type="number"
                            min={1}
                            max={mediaMode === "MODEL_3D" ? 30 : 200}
                            step={mediaMode === "MODEL_3D" ? 0.5 : 2}
                            value={
                              mediaMode === "MODEL_3D"
                                ? Number((pt.tolerance_radius_m * 100).toFixed(1))
                                : pt.tolerance_radius_px
                            }
                            onChange={(e) => {
                              const val = Number(e.target.value) || 1;
                              setPoints((prev) =>
                                prev.map((p) =>
                                  p.id === pt.id
                                    ? mediaMode === "MODEL_3D"
                                      ? { ...p, tolerance_radius_m: val / 100 }
                                      : { ...p, tolerance_radius_px: val }
                                    : p
                                )
                              );
                            }}
                            className="h-6 w-16 border border-slate-200 bg-white px-1.5 text-right text-xs"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {interactionType === "sequence" && (
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Thứ tự các bước ({sequenceItems.length})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setSequenceItems((prev) => [
                        ...prev,
                        { id: `step-${Date.now()}`, text: `Bước ${prev.length + 1}` },
                      ])
                    }
                    className="h-7 rounded-none px-2 text-xs gap-1 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Thêm bước
                  </Button>
                </div>

                <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                  {sequenceItems.map((item, idx) => (
                    <div key={item.id} className="flex items-center gap-1.5">
                      <span className="flex h-7 w-6 shrink-0 items-center justify-center bg-slate-100 text-xs font-bold text-slate-700">
                        {idx + 1}
                      </span>
                      <Input
                        value={item.text}
                        onChange={(e) =>
                          setSequenceItems((prev) =>
                            prev.map((s) =>
                              s.id === item.id ? { ...s, text: e.target.value } : s
                            )
                          )
                        }
                        className="h-7 flex-1 rounded-none text-xs"
                      />
                      {visualUrl && (
                        <button
                          type="button"
                          title="Ghim mốc minh họa"
                          onClick={() =>
                            setActivePlacementId(activePlacementId === item.id ? null : item.id)
                          }
                          className={`p-1.5 border cursor-pointer ${
                            activePlacementId === item.id
                              ? "border-amber-500 bg-amber-500 text-white"
                              : "border-slate-200 bg-white text-slate-600"
                          }`}
                        >
                          <Crosshair className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={sequenceItems.length <= 2}
                        onClick={() => {
                          setSequenceItems((prev) => prev.filter((s) => s.id !== item.id));
                          setSequenceAnchors((prev) => prev.filter((a) => a.step_id !== item.id));
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {interactionType === "image-region" && (
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <span className="text-xs font-bold text-slate-800">
                  Các vùng đã vẽ ({regions.length})
                </span>
                <div className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
                  {regions.map((reg, idx) => (
                    <div key={reg.id} className="flex items-center gap-1.5">
                      <span className="flex h-7 w-6 shrink-0 items-center justify-center bg-slate-100 text-xs font-bold text-slate-700">
                        {idx + 1}
                      </span>
                      <Input
                        value={reg.label}
                        onChange={(e) =>
                          setRegions((prev) =>
                            prev.map((r) =>
                              r.id === reg.id ? { ...r, label: e.target.value } : r
                            )
                          )
                        }
                        className="h-7 flex-1 rounded-none text-xs"
                      />
                      <label className="flex items-center gap-1 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={correctRegionIds.includes(reg.id)}
                          onChange={(e) =>
                            setCorrectRegionIds((prev) =>
                              e.target.checked
                                ? [...prev, reg.id]
                                : prev.filter((id) => id !== reg.id)
                            )
                          }
                          className="accent-emerald-600"
                        />
                        Đúng
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setRegions((prev) => prev.filter((r) => r.id !== reg.id));
                          setCorrectRegionIds((prev) => prev.filter((id) => id !== reg.id));
                        }}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {interactionType === "audio-count" && (
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Số nhịp chuẩn</label>
                  <Input
                    type="number"
                    min={1}
                    value={expectedCount}
                    onChange={(e) => setExpectedCount(Number(e.target.value) || 0)}
                    className="rounded-none text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Sai số (±)</label>
                  <Input
                    type="number"
                    min={0}
                    value={countTolerance}
                    onChange={(e) => setCountTolerance(Number(e.target.value) || 0)}
                    className="rounded-none text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">Thời lượng (s)</label>
                  <Input
                    type="number"
                    min={1}
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(Number(e.target.value) || 30)}
                    className="rounded-none text-xs"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setStep(1)}
                className="rounded-none gap-1 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Quay lại
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => validateStep2() && setStep(3)}
                className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 gap-1 cursor-pointer"
              >
                Tiếp tục
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="border border-slate-200 bg-white p-6 space-y-6">
          <StationReasoningEditor
            questions={reasoningQuestions}
            onChange={setReasoningQuestions}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <div className="md:col-span-2 space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Giải thích đáp án (tùy chọn)
              </label>
              <textarea
                rows={3}
                value={answerExplanation}
                onChange={(e) => setAnswerExplanation(e.target.value)}
                placeholder="Nhận xét hoặc giải thích chuyên môn sau khi hoàn thành trạm..."
                className="w-full border border-slate-200 p-2.5 text-sm text-slate-900 focus:border-[#0A3268] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Trạng thái phát hành</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
                className="h-9 w-full border border-slate-200 bg-white px-3 text-sm text-slate-800"
              >
                <option value="INACTIVE">Chưa kích hoạt</option>
                <option value="ACTIVE">Mở cho kỳ thi</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(2)}
              className="rounded-none gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay lại
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 gap-1.5 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang lưu...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  {editingStationId ? "Lưu thay đổi" : "Lưu trạm thi"}
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      <AssetLibraryModal
        open={libraryModalOpen}
        mediaType={
          interactionType === "audio-count"
            ? "AUDIO"
            : interactionType === "image-region"
              ? "IMAGE"
              : "ALL"
        }
        onClose={() => setLibraryModalOpen(false)}
        onSelect={handleSelectLibraryAsset}
      />

      <CreateStationBankModal
        open={bankModalOpen}
        defaultSpecialty={specialty}
        onClose={() => setBankModalOpen(false)}
        onCreated={(bank) => {
          onBankCreated(bank);
          setStationBankId(bank._id);
        }}
      />
    </div>
  );
}
