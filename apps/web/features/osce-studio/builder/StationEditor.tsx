"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Box,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Model3DCanvas } from "../canvas/Model3DCanvas";
import { Canvas2DEditor } from "../canvas/Canvas2DEditor";
import { captureGlbThumbnail } from "../canvas/glbThumbnail";
import { CreateStationBankModal } from "./CreateStationBankModal";
import { StationReasoningEditor } from "./StationReasoningEditor";
import { TemplatePreviewModal, type TemplatePreviewDraft } from "./TemplatePreviewModal";
import {
  createTemplateStation,
  fetchLibraryAssets,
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

const INTERACTION_OPTIONS: { value: TemplateInteractionType; label: string }[] = [
  { value: "hotspot-sequence", label: "Chạm mốc giải phẫu theo thứ tự" },
  { value: "sequence", label: "Sắp xếp các bước quy trình" },
  { value: "image-region", label: "Chọn vùng giải phẫu trên ảnh" },
  { value: "audio-count", label: "Nghe âm thanh và đếm nhịp" },
];

const DEFAULT_PROMPTS: Record<TemplateInteractionType, string> = {
  "hotspot-sequence": "Chạm các mốc giải phẫu theo đúng thứ tự yêu cầu.",
  sequence: "Sắp xếp các bước quy trình theo đúng thứ tự.",
  "image-region": "Chọn các vùng giải phẫu tương ứng trên hình ảnh.",
  "audio-count": "Nghe đoạn âm thanh và đếm chính xác số nhịp.",
};

interface StationEditorProps {
  banks: StationBankItem[];
  initialBankId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  editingStationId?: string | null;
  onBankCreated: (bank: StationBankItem) => void;
  onSaved: () => void;
  onCancelEdit?: () => void;
}

export function StationEditor({
  banks,
  initialBankId,
  onDirtyChange,
  editingStationId = null,
  onBankCreated,
  onSaved,
  onCancelEdit,
}: StationEditorProps) {
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [infoExpanded, setInfoExpanded] = useState(!editingStationId);
  const [reasoningExpanded, setReasoningExpanded] = useState(false);

  const [stationBankId, setStationBankId] = useState(initialBankId || "");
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

  const [shelfTab, setShelfTab] = useState<"library" | "upload">("library");
  const [libraryAssets, setLibraryAssets] = useState<LibraryAssetItem[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryType, setLibraryType] = useState("ALL");
  const [emptyDropHover, setEmptyDropHover] = useState(false);

  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const loadLibrary = useCallback(async () => {
    setLibraryLoading(true);
    try {
      const list = await fetchLibraryAssets({
        mediaType: libraryType,
        search: librarySearch,
      });
      setLibraryAssets(list);
    } catch {
      setLibraryAssets([]);
    } finally {
      setLibraryLoading(false);
    }
  }, [libraryType, librarySearch]);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    if (!stationBankId && initialBankId && !editingStationId) {
      setStationBankId(initialBankId);
    }
  }, [initialBankId, stationBankId, editingStationId]);

  useEffect(() => {
    if (!editingStationId) {
      setInfoExpanded(true);
      return;
    }
    setInfoExpanded(false);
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

  const handleImageDimensionsLoaded = (nextW: number, nextH: number) => {
    if (!nextW || !nextH) return;
    if (nextW === imageWidth && nextH === imageHeight) return;
    const scaleX = imageWidth > 0 ? nextW / imageWidth : 1;
    const scaleY = imageHeight > 0 ? nextH / imageHeight : 1;
    setPoints((prev) =>
      prev.map((pt) => ({
        ...pt,
        x: Math.round(Math.max(0, Math.min(nextW, pt.x * scaleX))),
        y: Math.round(Math.max(0, Math.min(nextH, pt.y * scaleY))),
      }))
    );
    setSequenceAnchors((prev) =>
      prev.map((a) => ({
        ...a,
        x: Math.round(Math.max(0, Math.min(nextW, a.x * scaleX))),
        y: Math.round(Math.max(0, Math.min(nextH, a.y * scaleY))),
      }))
    );
    setImageWidth(nextW);
    setImageHeight(nextH);
  };

  const applyLibraryAsset = (asset: LibraryAssetItem) => {
    if (asset.media_type === "AUDIO") {
      setAudioAssetId(asset.id);
      setAudioUrl(asset.url);
      if (interactionType === "audio-count") {
        setMediaMode("AUDIO_ONLY");
      }
      toast.success(`Đã gắn âm thanh "${asset.title}".`);
      return;
    }

    setVisualAssetId(asset.id);
    setVisualUrl(asset.url);
    if (asset.media_type === "MODEL_3D") {
      const changedModel = visualAssetId !== asset.id;
      setMediaMode("MODEL_3D");
      if (changedModel) {
        setPoints((prev) => prev.map((p) => ({ ...p, position3D: null })));
        setSequenceAnchors((prev) => prev.map((a) => ({ ...a, position3D: null })));
      }
      if (interactionType === "image-region") {
        setInteractionType("hotspot-sequence");
      }
      toast.success(`Đã đặt mô hình "${asset.title}" vào khung thiết kế.`);
    } else {
      setMediaMode("IMAGE_2D");
      toast.success(`Đã đặt hình ảnh "${asset.title}" làm nền.`);
    }
  };

  const handleDropAssetId = (assetId: string) => {
    const found = libraryAssets.find((a) => a.id === assetId);
    if (found) applyLibraryAsset(found);
  };

  const handleUploadDirectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingFile(true);
    try {
      const thumb = file.name.toLowerCase().endsWith(".glb")
        ? await captureGlbThumbnail(file)
        : null;
      const res = await uploadStationOwnedAsset(file, stationCode || undefined, thumb);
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

  const handleInteractionChange = (nextType: TemplateInteractionType) => {
    if (nextType === "image-region" && mediaMode === "MODEL_3D") {
      toast.error("Chế độ chọn vùng hiện chỉ áp dụng cho hình ảnh 2D. Hãy chọn một hình ảnh ở kệ bên trái.");
      return;
    }
    setInteractionType(nextType);
    if (nextType === "audio-count") {
      setMediaMode("AUDIO_ONLY");
    } else if (mediaMode === "AUDIO_ONLY") {
      setMediaMode(visualUrl ? "IMAGE_2D" : "MODEL_3D");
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

  const removePoint = (id: string) => {
    setPoints((prev) => prev.filter((p) => p.id !== id));
    if (activePlacementId === id) setActivePlacementId(null);
  };

  const addSequenceStep = () => {
    const id = `step-${Date.now()}`;
    setSequenceItems((prev) => [...prev, { id, text: `Bước ${prev.length + 1}` }]);
  };

  const moveSequenceStep = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= sequenceItems.length) return;
    const copy = [...sequenceItems];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setSequenceItems(copy);
  };

  const removeSequenceStep = (id: string) => {
    if (sequenceItems.length <= 2) return;
    setSequenceItems((prev) => prev.filter((s) => s.id !== id));
    setSequenceAnchors((prev) => prev.filter((a) => a.step_id !== id));
    if (activePlacementId === id) setActivePlacementId(null);
  };

  const handle3DSurfacePick = (pos: Position3D) => {
    if (!activePlacementId) return;
    if (interactionType === "hotspot-sequence") {
      setPoints((prev) =>
        prev.map((p) => (p.id === activePlacementId ? { ...p, position3D: pos } : p))
      );
      setActivePlacementId(null);
      toast.success("Đã đặt vị trí mốc trên mô hình 3D.");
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
      setActivePlacementId(null);
      toast.success("Đã gắn vị trí cho bước trên mô hình 3D.");
    }
  };

  const handle2DPlace = (x: number, y: number) => {
    if (!activePlacementId) return;
    if (interactionType === "hotspot-sequence") {
      setPoints((prev) =>
        prev.map((p) => (p.id === activePlacementId ? { ...p, x, y } : p))
      );
      setActivePlacementId(null);
    } else if (interactionType === "sequence") {
      setSequenceAnchors((prev) => {
        const exists = prev.some((a) => a.step_id === activePlacementId);
        if (exists) {
          return prev.map((a) => (a.step_id === activePlacementId ? { ...a, x, y } : a));
        }
        return [...prev, { step_id: activePlacementId, x, y, position3D: null }];
      });
      setActivePlacementId(null);
    }
  };

  const handle2DMove = (id: string, x: number, y: number) => {
    if (interactionType === "hotspot-sequence") {
      setPoints((prev) => prev.map((p) => (p.id === id ? { ...p, x, y } : p)));
    } else if (interactionType === "sequence") {
      setSequenceAnchors((prev) =>
        prev.map((a) => (a.step_id === id ? { ...a, x, y } : a))
      );
    }
  };

  const handleMoveRegionVertex = (
    regionId: string,
    vertexIndex: number,
    x: number,
    y: number
  ) => {
    setRegions((prev) =>
      prev.map((r) =>
        r.id === regionId
          ? {
              ...r,
              vertices: r.vertices.map((v, idx) =>
                idx === vertexIndex ? ([x, y] as [number, number]) : v
              ),
            }
          : r
      )
    );
  };

  const handleAddRegion = (vertices: [number, number][]) => {
    const id = `region-${Date.now()}`;
    setRegions((prev) => [
      ...prev,
      { id, label: `Vùng ${prev.length + 1}`, vertices },
    ]);
    if (correctRegionIds.length === 0) {
      setCorrectRegionIds([id]);
    }
  };

  const markers3D = useMemo<Model3DMarker[]>(() => {
    if (interactionType === "hotspot-sequence") {
      return points
        .filter((p) => p.position3D && p.position3D.length === 3)
        .map((p, idx) => ({
          id: p.id,
          label: p.label,
          number: String(idx + 1),
          position3D: p.position3D,
          tone: activePlacementId === p.id ? "active" : "idle",
        }));
    }
    if (interactionType === "sequence") {
      return sequenceAnchors
        .filter((a) => a.position3D && a.position3D.length === 3)
        .map((a) => {
          const stepIdx = sequenceItems.findIndex((s) => s.id === a.step_id);
          return {
            id: a.step_id,
            label: sequenceItems[stepIdx]?.text || a.step_id,
            number: String(stepIdx + 1),
            position3D: a.position3D,
            tone: activePlacementId === a.step_id ? "active" : "anchor",
          };
        });
    }
    return [];
  }, [interactionType, points, sequenceAnchors, sequenceItems, activePlacementId]);

  const previewDraft = useMemo<TemplatePreviewDraft>(
    () => ({
      title: title.trim() || "Bản nháp trạm thi",
      station_code: stationCode.trim() || undefined,
      specialty,
      time_limit: timeLimit,
      instruction: instruction.trim() || undefined,
      visual_url: visualUrl,
      audio_url: audioUrl,
      template_config: {
        media_mode: interactionType === "audio-count" ? "AUDIO_ONLY" : mediaMode,
        visual_asset_id: interactionType === "audio-count" ? null : visualAssetId,
        image_width: mediaMode === "IMAGE_2D" ? imageWidth : null,
        image_height: mediaMode === "IMAGE_2D" ? imageHeight : null,
        audio_asset_id: interactionType === "audio-count" ? audioAssetId : null,
        interaction_type: interactionType,
        hide_markers: hideMarkers,
        prompt: DEFAULT_PROMPTS[interactionType],
        points: interactionType === "hotspot-sequence" ? points : [],
        sequence_items: interactionType === "sequence" ? sequenceItems : [],
        sequence_anchors: interactionType === "sequence" ? sequenceAnchors : [],
        regions: interactionType === "image-region" ? regions : [],
        correct_order_ids:
          interactionType === "hotspot-sequence"
            ? points.map((p) => p.id)
            : interactionType === "sequence"
            ? sequenceItems.map((s) => s.id)
            : [],
        correct_region_ids: interactionType === "image-region" ? correctRegionIds : [],
        expected_count: interactionType === "audio-count" ? expectedCount : null,
        count_tolerance: countTolerance,
        duration_seconds: interactionType === "audio-count" ? durationSeconds : null,
        answer_explanation: answerExplanation.trim() || null,
        practice_max_score: practiceMaxScore,
      },
    }),
    [
      title,
      stationCode,
      specialty,
      timeLimit,
      instruction,
      visualUrl,
      audioUrl,
      interactionType,
      mediaMode,
      visualAssetId,
      imageWidth,
      imageHeight,
      audioAssetId,
      hideMarkers,
      points,
      sequenceItems,
      sequenceAnchors,
      regions,
      correctRegionIds,
      expectedCount,
      countTolerance,
      durationSeconds,
      answerExplanation,
      practiceMaxScore,
    ]
  );

  const validateBeforeSave = (): string | null => {
    if (!stationBankId) {
      setInfoExpanded(true);
      return "Vui lòng chọn hoặc tạo ngân hàng đề thi.";
    }
    if (!editingStationId && !banks.find(bank => bank._id === stationBankId)?.mapped) return "Kho cần mã chuyên ngành hợp lệ trước khi thêm trạm.";
    if (!title.trim() || title.trim().length < 2) {
      setInfoExpanded(true);
      return "Vui lòng nhập tên trạm thi.";
    }
    if (interactionType === "hotspot-sequence") {
      if (!visualAssetId) return "Vui lòng chọn mô hình 3D hoặc hình ảnh 2D cho trạm.";
      if (points.length === 0) return "Vui lòng thêm ít nhất 1 mốc giải phẫu.";
      if (mediaMode === "MODEL_3D" && points.some((p) => !p.position3D)) {
        return "Vui lòng đặt vị trí cho tất cả các mốc lên mô hình 3D.";
      }
    } else if (interactionType === "image-region") {
      if (!visualAssetId || mediaMode !== "IMAGE_2D") {
        return "Chế độ chọn vùng yêu cầu hình ảnh 2D.";
      }
      if (regions.length === 0) return "Vui lòng vẽ ít nhất 1 vùng trên hình ảnh.";
      if (correctRegionIds.length === 0) return "Vui lòng chọn ít nhất 1 vùng đáp án đúng.";
    } else if (interactionType === "sequence") {
      if (sequenceItems.length < 2) return "Vui lòng tạo ít nhất 2 bước quy trình.";
    } else if (interactionType === "audio-count") {
      if (!audioAssetId) return "Vui lòng chọn hoặc tải lên tệp âm thanh.";
    }
    return null;
  };

  const signature = JSON.stringify({stationBankId, title, stationCode, timeLimit, instruction, status, previewDraft, reasoningQuestions});
  const savedSignature = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (loadingDetail) {savedSignature.current = undefined; return;}
    if (savedSignature.current === undefined) savedSignature.current = signature;
    onDirtyChange?.(signature !== savedSignature.current);
  }, [loadingDetail, signature, onDirtyChange]);

  const handleSave = async () => {
    const errMsg = validateBeforeSave();
    if (errMsg) {
      toast.error(errMsg);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        station_bank_id: stationBankId,
        station_code: stationCode.trim() || undefined,
        title: title.trim(),
        specialty,
        time_limit: timeLimit,
        instruction: instruction.trim(),
        status,
        template_config: previewDraft.template_config,
        reasoning_questions: reasoningQuestions.filter((q) => q.question_content.trim()),
      };

      if (editingStationId) {
        await updateTemplateStation(editingStationId, payload);
        toast.success("Đã cập nhật trạm thi thành công.");
      } else {
        await createTemplateStation(payload);
        toast.success("Đã tạo trạm thi mới thành công.");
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
        <Loader2 className="h-5 w-5 animate-spin text-[#0A3268]" />
        <span>Đang tải dữ liệu trạm thi...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-slate-200 bg-white px-4 py-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {editingStationId ? `Đang chỉnh sửa · ${stationCode}` : "Phòng thiết kế trạm trực quan"}
          </p>
          <h2 className="text-base font-bold text-slate-900 truncate">
            {title.trim() || "Trạm thi mô phỏng mới"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onCancelEdit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancelEdit}
              className="rounded-none text-xs cursor-pointer"
            >
              Quay lại
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPreviewOpen(true)}
            className="rounded-none border-blue-200 text-[#0A3268] hover:bg-blue-50 gap-1.5 text-xs cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            Chạy thử ngay
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={handleSave}
            className="rounded-none bg-[#0A3268] text-white hover:bg-blue-900 gap-1.5 text-xs cursor-pointer"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{editingStationId ? "Lưu thay đổi" : "Lưu trạm thi"}</span>
          </Button>
        </div>
      </div>

      <section className="border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setInfoExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            {infoExpanded ? (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronRight className="h-4 w-4 text-slate-500" />
            )}
            <span className="text-sm font-bold text-slate-900">
              1. Thông tin chung & Tình huống lâm sàng
            </span>
            {!infoExpanded && title.trim() && (
              <span className="text-xs text-slate-500 truncate max-w-md">
                — {title} · {specialty} · {timeLimit} giây
              </span>
            )}
          </div>
          <span className="text-xs text-slate-400">
            {infoExpanded ? "Thu gọn" : "Mở rộng"}
          </span>
        </button>

        {infoExpanded && (
          <div className="border-t border-slate-100 p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Ngân hàng đề thi *</label>
                <div className="flex gap-1.5">
                  <select
                    value={stationBankId}
                    onChange={(e) => setStationBankId(e.target.value)}
                    className="h-9 flex-1 min-w-0 border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#0A3268] focus:outline-none"
                  >
                    <option value="">-- Chọn ngân hàng đề --</option>
                    {banks.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.title} ({b.specialty_name || b.specialty || "Chưa gán mã"})
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setBankModalOpen(true)}
                    className="h-9 rounded-none px-2.5 text-xs gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Mới
                  </Button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Tên trạm thi *</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Đặt điện cực ECG 12 chuyển đạo"
                  className="h-9 rounded-none text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Mã trạm (tự sinh nếu bỏ trống)
                </label>
                <Input
                  value={stationCode}
                  onChange={(e) => setStationCode(e.target.value.toUpperCase())}
                  placeholder="OSCE-ECG-01"
                  disabled={Boolean(editingStationId)}
                  className="h-9 rounded-none font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Chuyên khoa</label>
                <input
                  readOnly
                  value={banks.find(bank => bank._id === stationBankId)?.specialty_name || specialty}
                  className="h-9 w-full border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Thời gian làm bài (giây)
                </label>
                <Input
                  type="number"
                  min={30}
                  max={3600}
                  value={timeLimit}
                  onChange={(e) => setTimeLimit(Number(e.target.value) || 240)}
                  className="h-9 rounded-none text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Trạng thái phát hành</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
                  className="h-9 w-full border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                >
                  <option value="INACTIVE">Tạm dừng (Bản nháp)</option>
                  <option value="ACTIVE">Đang hoạt động</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                Tình huống lâm sàng / Hướng dẫn cho học viên
              </label>
              <textarea
                rows={2}
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="Mô tả ngắn gọn ca bệnh, bối cảnh và nhiệm vụ học viên cần thực hiện..."
                className="w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-[#0A3268] focus:outline-none"
              />
            </div>
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)_320px] gap-4 items-start">
        <aside className="border border-slate-200 bg-white flex flex-col max-h-[680px]">
          <div className="border-b border-slate-100 p-3 space-y-2.5">
            <div>
              <p className="text-xs font-bold text-slate-900">Kệ tài nguyên</p>
              <p className="text-[11px] text-slate-500">Kéo-thả hoặc bấm chọn vào khung thiết kế</p>
            </div>

            <div className="grid grid-cols-2 border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setShelfTab("library")}
                className={`py-1.5 font-semibold transition-colors cursor-pointer ${
                  shelfTab === "library"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Kho chung ({libraryAssets.length})
              </button>
              <button
                type="button"
                onClick={() => setShelfTab("upload")}
                className={`py-1.5 font-semibold transition-colors cursor-pointer ${
                  shelfTab === "upload"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tải từ máy
              </button>
            </div>
          </div>

          {shelfTab === "library" ? (
            <div className="flex flex-1 min-h-0 flex-col p-3 space-y-2.5">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={librarySearch}
                  onChange={(e) => setLibrarySearch(e.target.value)}
                  placeholder="Tìm hình, mô hình 3D..."
                  className="h-8 pl-8 rounded-none text-xs"
                />
              </div>

              <select
                value={libraryType}
                onChange={(e) => setLibraryType(e.target.value)}
                className="h-8 w-full border border-slate-200 bg-white px-2 text-xs text-slate-700"
              >
                <option value="ALL">Tất cả loại</option>
                <option value="MODEL_3D">Mô hình 3D</option>
                <option value="IMAGE">Hình ảnh 2D</option>
                <option value="AUDIO">Âm thanh</option>
              </select>

              <div className="flex-1 overflow-y-auto space-y-2 pr-0.5">
                {libraryLoading ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Đang tải kho...
                  </div>
                ) : libraryAssets.length === 0 ? (
                  <div className="border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                    Chưa có tài nguyên phù hợp. Bạn có thể chuyển sang tab{" "}
                    <strong>Tải từ máy</strong> hoặc thêm ở mục Kho tài nguyên.
                  </div>
                ) : (
                  libraryAssets.map((asset) => {
                    const isSelected =
                      visualAssetId === asset.id || audioAssetId === asset.id;
                    return (
                      <div
                        key={asset.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("application/x-osce-asset", asset.id);
                        }}
                        onClick={() => applyLibraryAsset(asset)}
                        className={`group flex items-center gap-2.5 border p-2 transition-colors cursor-pointer ${
                          isSelected
                            ? "border-[#0A3268] bg-blue-50/50"
                            : "border-slate-200 bg-white hover:border-[#0A3268]/50 hover:bg-slate-50"
                        }`}
                      >
                        <div className="relative flex h-12 w-14 shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-[#f4f6f2]">
                          {asset.media_type === "IMAGE" ? (
                            <img
                              src={asset.url}
                              alt={asset.title}
                              className="h-full w-full object-contain p-0.5"
                              draggable={false}
                            />
                          ) : asset.preview_url ? (
                            <img
                              src={asset.preview_url}
                              alt={asset.title}
                              className="h-full w-full object-contain p-0.5"
                              draggable={false}
                            />
                          ) : asset.media_type === "MODEL_3D" ? (
                            <Box className="h-5 w-5 text-[#0A3268]" />
                          ) : (
                            <Volume2 className="h-5 w-5 text-blue-700" />
                          )}
                          <span className="absolute right-0.5 bottom-0.5 bg-white/90 px-1 text-[9px] font-bold text-[#0A3268]">
                            {asset.media_type === "MODEL_3D"
                              ? "3D"
                              : asset.media_type === "AUDIO"
                              ? "MP3"
                              : "2D"}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-tight">
                            {asset.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-500 truncate">
                            {asset.folder_label || asset.specialty}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="p-3.5 space-y-3">
              <label className="flex flex-col items-center justify-center gap-2 border border-dashed border-slate-300 bg-slate-50 px-3 py-8 text-center text-xs text-slate-600 hover:border-[#0A3268] cursor-pointer">
                {uploadingFile ? (
                  <Loader2 className="h-6 w-6 animate-spin text-[#0A3268]" />
                ) : (
                  <Upload className="h-6 w-6 text-[#0A3268]" />
                )}
                <span className="font-semibold text-slate-800">
                  {uploadingFile ? "Đang tải tệp lên..." : "Chọn tệp từ máy tính"}
                </span>
                <span className="text-[11px] text-slate-500">
                  Hỗ trợ mô hình 3D (.glb), ảnh (.png, .jpg, .webp, .svg) và âm thanh (.wav, .mp3)
                </span>
                <input
                  type="file"
                  accept=".glb,.png,.jpg,.jpeg,.webp,.svg,.wav,.mp3,.ogg"
                  className="hidden"
                  disabled={uploadingFile}
                  onChange={handleUploadDirectFile}
                />
              </label>

              {visualUrl && (
                <div className="border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <p className="font-semibold text-slate-700">Tài nguyên đang gắn:</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {mediaMode === "MODEL_3D" ? "Mô hình giải phẫu 3D" : "Hình ảnh minh họa 2D"}
                  </p>
                </div>
              )}
            </div>
          )}
        </aside>

        <div className="border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              {interactionType === "hotspot-sequence" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={addPoint}
                  className="h-8 rounded-none bg-[#0A3268] text-white hover:bg-blue-900 gap-1 text-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm mốc mới
                </Button>
              )}
              {interactionType === "sequence" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={addSequenceStep}
                  className="h-8 rounded-none bg-[#0A3268] text-white hover:bg-blue-900 gap-1 text-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm bước
                </Button>
              )}
              {activePlacementId && (
                <span className="inline-flex items-center gap-1.5 border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#0A3268]">
                  <Crosshair className="h-3.5 w-3.5" />
                  Đang chọn vị trí đặt lên khung hình
                </span>
              )}
            </div>

            <span className="text-xs text-slate-500">
              {interactionType === "hotspot-sequence"
                ? `${points.length} mốc`
                : interactionType === "sequence"
                ? `${sequenceItems.length} bước · ${sequenceAnchors.length} vị trí`
                : interactionType === "image-region"
                ? `${regions.length} vùng`
                : `${durationSeconds} giây`}
            </span>
          </div>

          {interactionType === "audio-count" ? (
            <div className="flex flex-col items-center justify-center border border-slate-200 bg-[#f4f6f2] p-10 min-h-[420px] space-y-4">
              <div className="flex h-14 w-14 items-center justify-center bg-[#0A3268] text-white">
                <Volume2 className="h-7 w-7" />
              </div>
              {audioUrl ? (
                <audio controls src={audioUrl} className="w-full max-w-md" />
              ) : (
                <p className="text-sm text-slate-500 text-center max-w-sm">
                  Chọn tệp âm thanh ở kệ tài nguyên bên trái hoặc tải tệp âm thanh từ máy tính.
                </p>
              )}
            </div>
          ) : visualUrl ? (
            mediaMode === "MODEL_3D" ? (
              <Model3DCanvas
                src={visualUrl}
                markers={markers3D}
                placementEnabled={Boolean(activePlacementId)}
                activePlacementId={activePlacementId}
                onSurfacePick={handle3DSurfacePick}
                onMarkerClick={setActivePlacementId}
                onDropAsset={handleDropAssetId}
                className="h-[500px]"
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
                onPlacePoint={handle2DPlace}
                onMovePoint={handle2DMove}
                onMoveRegionVertex={handleMoveRegionVertex}
                onAddRegion={handleAddRegion}
                onImageLoaded={handleImageDimensionsLoaded}
                onDropAsset={handleDropAssetId}
              />
            )
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setEmptyDropHover(true);
              }}
              onDragLeave={() => setEmptyDropHover(false)}
              onDrop={(e) => {
                e.preventDefault();
                setEmptyDropHover(false);
                const assetId = e.dataTransfer.getData("application/x-osce-asset");
                if (assetId) handleDropAssetId(assetId);
              }}
              className={`flex flex-col items-center justify-center border border-dashed min-h-[460px] p-8 text-center transition-colors ${
                emptyDropHover
                  ? "border-[#0A3268] bg-blue-50/60"
                  : "border-slate-300 bg-[#f4f6f2]"
              }`}
            >
              <div className="mb-3 flex h-14 w-14 items-center justify-center border border-slate-200 bg-white text-[#0A3268]">
                <ImageIcon className="h-7 w-7" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                Kéo hình ảnh hoặc mô hình 3D từ kệ bên trái thả vào đây
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-md">
                Hoặc bấm trực tiếp vào một tài nguyên ở kệ bên trái để mở ngay trên khung thiết kế.
              </p>
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            {mediaMode === "MODEL_3D"
              ? activePlacementId
                ? "Xoay mô hình tới góc nhìn rõ rồi chạm lên bề mặt để gắn vị trí cho mốc đang chọn."
                : "Bấm nút định vị bên phải cạnh từng mốc, sau đó chạm lên bề mặt mô hình 3D."
              : interactionType === "image-region"
              ? "Nhấn lần lượt ít nhất 3 điểm trên ảnh để tạo vùng. Kéo trực tiếp các đỉnh tròn để chỉnh lại đường viền vùng."
              : "Kéo trực tiếp các chấm tròn trên hình để tinh chỉnh vị trí từng mốc."}
          </p>
        </div>

        <aside className="border border-slate-200 bg-white p-4 space-y-4 max-h-[680px] overflow-y-auto">
          <div>
            <p className="text-xs font-bold text-slate-900">Cấu hình tương tác & Đáp án</p>
            <p className="text-[11px] text-slate-500">Thiết lập mẫu bài thi và chấm điểm</p>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Hình thức tương tác</label>
            <select
              value={interactionType}
              onChange={(e) =>
                handleInteractionChange(e.target.value as TemplateInteractionType)
              }
              className="h-9 w-full border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
            >
              {INTERACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {interactionType === "hotspot-sequence" && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <label className="flex items-start gap-2 border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideMarkers}
                  onChange={(e) => setHideMarkers(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 accent-[#0A3268]"
                />
                <span>
                  <strong className="block text-slate-900">Ẩn vị trí mốc khi thi</strong>
                  <span className="text-[11px] text-slate-500">
                    Học viên tự xác định vị trí chính xác trên mô hình, không hiện chấm gợi ý.
                  </span>
                </span>
              </label>

              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Thứ tự đáp án ({points.length})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addPoint}
                  className="h-7 rounded-none px-2 text-xs gap-1 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  Thêm mốc
                </Button>
              </div>

              {points.length === 0 ? (
                <p className="border border-dashed border-slate-200 bg-slate-50 p-3 text-center text-xs text-slate-500">
                  Chưa có mốc nào. Bấm Thêm mốc để bắt đầu.
                </p>
              ) : (
                <div className="space-y-2">
                  {points.map((pt, idx) => {
                    const placed = mediaMode === "MODEL_3D" ? Boolean(pt.position3D) : true;
                    return (
                      <div
                        key={pt.id}
                        className={`border p-2 space-y-1.5 ${
                          activePlacementId === pt.id
                            ? "border-[#0A3268] bg-blue-50/40"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center bg-[#0A3268] text-[10px] font-bold text-white">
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
                            className="h-7 flex-1 rounded-none text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setActivePlacementId(activePlacementId === pt.id ? null : pt.id)
                            }
                            title="Chấm vị trí lên khung hình"
                            className={`flex h-7 w-7 shrink-0 items-center justify-center border cursor-pointer ${
                              activePlacementId === pt.id
                                ? "border-[#0A3268] bg-[#0A3268] text-white"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            <Crosshair className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-[11px]">
                          <span className={placed ? "text-emerald-700 font-medium" : "text-amber-600 font-medium"}>
                            {placed ? "Đã định vị" : "Chưa đặt lên mô hình 3D"}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => movePoint(idx, -1)}
                              className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === points.length - 1}
                              onClick={() => movePoint(idx, 1)}
                              className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removePoint(pt.id)}
                              className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {interactionType === "sequence" && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Các bước theo thứ tự đúng ({sequenceItems.length})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addSequenceStep}
                  className="h-7 rounded-none px-2 text-xs gap-1 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  Thêm bước
                </Button>
              </div>

              <div className="space-y-2">
                {sequenceItems.map((item, idx) => {
                  const hasAnchor = sequenceAnchors.some((a) => a.step_id === item.id);
                  return (
                    <div
                      key={item.id}
                      className={`border p-2 space-y-1.5 ${
                        activePlacementId === item.id
                          ? "border-[#0A3268] bg-blue-50/40"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center bg-[#0A3268] text-[10px] font-bold text-white">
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
                            onClick={() =>
                              setActivePlacementId(
                                activePlacementId === item.id ? null : item.id
                              )
                            }
                            title="Gắn vị trí minh họa trên khung hình"
                            className={`flex h-7 w-7 shrink-0 items-center justify-center border cursor-pointer ${
                              activePlacementId === item.id
                                ? "border-[#0A3268] bg-[#0A3268] text-white"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            <Crosshair className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">
                          {hasAnchor ? "Đã gắn mốc minh họa" : "Chưa gắn mốc"}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSequenceStep(idx, -1)}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sequenceItems.length - 1}
                            onClick={() => moveSequenceStep(idx, 1)}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={sequenceItems.length <= 2}
                            onClick={() => removeSequenceStep(item.id)}
                            className="p-1 text-rose-500 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {interactionType === "image-region" && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-800">
                Các vùng đã vẽ ({regions.length})
              </p>
              {regions.length === 0 ? (
                <p className="border border-dashed border-slate-200 bg-slate-50 p-3 text-center text-xs text-slate-500">
                  Nhấn trực tiếp trên hình ảnh ở giữa để chấm các đỉnh và hoàn tất vùng.
                </p>
              ) : (
                <div className="space-y-2">
                  {regions.map((reg, idx) => {
                    const isCorrect = correctRegionIds.includes(reg.id);
                    return (
                      <div key={reg.id} className="border border-slate-200 p-2 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center bg-[#0A3268] text-[10px] font-bold text-white">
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
                          <button
                            type="button"
                            onClick={() => {
                              setRegions((prev) => prev.filter((r) => r.id !== reg.id));
                              setCorrectRegionIds((prev) => prev.filter((id) => id !== reg.id));
                            }}
                            className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isCorrect}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setCorrectRegionIds((prev) => [...prev, reg.id]);
                              } else {
                                setCorrectRegionIds((prev) =>
                                  prev.filter((id) => id !== reg.id)
                                );
                              }
                            }}
                            className="h-3.5 w-3.5 accent-emerald-600"
                          />
                          Đáp án đúng ({reg.vertices.length} đỉnh)
                        </label>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {interactionType === "audio-count" && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Số nhịp đáp án chuẩn</label>
                <Input
                  type="number"
                  min={1}
                  value={expectedCount}
                  onChange={(e) => setExpectedCount(Number(e.target.value) || 0)}
                  className="h-8 rounded-none text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Sai số cho phép (±)</label>
                  <Input
                    type="number"
                    min={0}
                    value={countTolerance}
                    onChange={(e) => setCountTolerance(Number(e.target.value) || 0)}
                    className="h-8 rounded-none text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Thời lượng (giây)</label>
                  <Input
                    type="number"
                    min={5}
                    value={durationSeconds}
                    onChange={(e) => setDurationSeconds(Number(e.target.value) || 30)}
                    className="h-8 rounded-none text-xs"
                  />
                </div>
              </div>
            </div>
          )}
        </aside>
      </section>

      <section className="border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setReasoningExpanded((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            {reasoningExpanded ? (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronRight className="h-4 w-4 text-slate-500" />
            )}
            <span className="text-sm font-bold text-slate-900">
              2. Điểm thực hành, Giải thích đáp án & Câu hỏi lập luận ({reasoningQuestions.length})
            </span>
          </div>
          <span className="text-xs text-slate-400">
            {reasoningExpanded ? "Thu gọn" : "Mở rộng"}
          </span>
        </button>

        {reasoningExpanded && (
          <div className="border-t border-slate-100 p-4 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-[190px_minmax(0,1fr)] gap-4 items-start">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Điểm tối đa phần thực hành
                </label>
                <Input
                  type="number"
                  min={0}
                  step={0.5}
                  value={practiceMaxScore}
                  onChange={(e) => setPracticeMaxScore(Number(e.target.value) || 0)}
                  className="h-10 rounded-none text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Giải thích đáp án (hiển thị sau khi nộp bài / chạy thử)
                </label>
                <textarea
                  rows={1}
                  value={answerExplanation}
                  onChange={(e) => setAnswerExplanation(e.target.value)}
                  placeholder="Giải thích chuyên môn giúp học viên đối chiếu sau khi hoàn thành trạm..."
                  className="block min-h-10 h-10 w-full resize-y overflow-y-auto border border-slate-200 bg-white px-3 py-2 text-xs leading-5 text-slate-800 focus:border-[#0A3268] focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <StationReasoningEditor
                questions={reasoningQuestions}
                onChange={setReasoningQuestions}
              />
            </div>
          </div>
        )}
      </section>

      <CreateStationBankModal
        open={bankModalOpen}
        onClose={() => setBankModalOpen(false)}
        onCreated={(bank) => {
          onBankCreated(bank);
          setStationBankId(bank._id);
        }}
      />

      <TemplatePreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        draft={previewDraft}
      />
    </div>
  );
}
