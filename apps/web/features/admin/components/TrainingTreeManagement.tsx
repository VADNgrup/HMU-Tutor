"use client";

import { useState, useEffect, useCallback } from "react";
import {
  GitFork,
  ChevronRight,
  ChevronDown,
  Layers,
  SlidersHorizontal,
  Save,
  Copy,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  Folder,
  Target,
  FileText,
  ArrowLeft,
} from "lucide-react";
import { formatAdminError, notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import {
  fetchAdminSpecialties,
  fetchTrainingTree,
  updateIRTConfig,
  updateContentStatus,
  copyTrainingTreeVersion,
  deleteTrainingContent,
} from "../services/admin.api";
import {
  TrainingTreeNode,
  CompetencyFrameworkSummary,
  ContentStatus,
  IRTNodeConfig,
  IRTPolicyConfig,
} from "../types/admin.types";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/common/Spinner";
import { allTrainingItems, type FrameworkItem } from "../services/training.api";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";

export function TrainingTreeManagement({ specialty, specialtyName }: { specialty?: string; specialtyName?: string }) {
  const [frameworks, setFrameworks] = useState<CompetencyFrameworkSummary[]>([]);
  const [selectedFrameworkId, setSelectedFrameworkId] = useState<string>("");
  const [treeData, setTreeData] = useState<TrainingTreeNode | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingTree, setLoadingTree] = useState(false);
  const [selectedNode, setSelectedNode] = useState<TrainingTreeNode | null>(null);
  const [selectedNodeKey, setSelectedNodeKey] = useState<string>("");
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({});

  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [copying, setCopying] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TrainingTreeNode | null>(null);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);

  useEffect(() => {
    return () => {
      setShowConfigModal(false);
    };
  }, []);

  const [policyForm, setPolicyForm] = useState<IRTPolicyConfig>({
    k: 30,
    min_evidence: 5,
    min_children: 2,
    q: 0.8,
    max_sd: 1.0,
  });

  const [nodeForm, setNodeForm] = useState<IRTNodeConfig>({
    loading: 1.0,
    mean: 0.0,
    sd: 1.0,
    cutpoints: [-1.5, -0.75, 0.0, 0.75, 1.5],
  });

  const handleSelectNode = useCallback((node: TrainingTreeNode, key: string) => {
    setSelectedNode(node);
    setSelectedNodeKey(key);

    if (node.kind === "framework") {
      const pol = (node.irt ?? {}) as IRTPolicyConfig;
      setPolicyForm({
        k: pol.k ?? 30,
        min_evidence: pol.min_evidence ?? 5,
        min_children: pol.min_children ?? 2,
        q: pol.q ?? 0.8,
        max_sd: pol.max_sd ?? 1.0,
      });
    } else if (node.irt) {
      const irtNode = node.irt as IRTNodeConfig;
      setNodeForm({
        loading: irtNode.loading ?? 1.0,
        mean: irtNode.mean ?? 0.0,
        sd: irtNode.sd ?? 1.0,
        cutpoints:
          irtNode.cutpoints && irtNode.cutpoints.length === 5
            ? irtNode.cutpoints
            : [-1.5, -0.75, 0.0, 0.75, 1.5],
      });
    } else {
      setNodeForm({
        loading: 1.0,
        mean: 0.0,
        sd: 1.0,
        cutpoints: [-1.5, -0.75, 0.0, 0.75, 1.5],
      });
    }
  }, []);

  const loadTree = useCallback(async (frameworkId: string) => {
    if (!frameworkId) return;
    try {
      setLoadingTree(true);
      setMessage(null);
      const [tree, topics] = await Promise.all([
        fetchTrainingTree(frameworkId), specialty ? allTrainingItems("topic", { specialty_code: specialty }) : Promise.resolve([]),
      ]);
      const codes = new Set(topics.map(topic => topic.code));
      const filter = (node: TrainingTreeNode): TrainingTreeNode => ({ ...node,
        children: node.children?.filter(child => child.kind !== "topic" || codes.has(child.code)).map(filter),
      });
      const data = specialty ? filter(tree) : tree;
      setTreeData(data);
      if (data) {
        handleSelectNode(data, `framework-${data.document_id}-${data.code}`);
      }
    } catch (err: unknown) {
      setMessage({ text: err instanceof Error ? err.message : "Lỗi tải cây đào tạo IRT", type: "error" });
    } finally {
      setLoadingTree(false);
    }
  }, [specialty, handleSelectNode]);

  const loadFrameworks = useCallback(async () => {
    try {
      setLoadingList(true);
      const [items, specialties] = await Promise.all([allTrainingItems("framework"), fetchAdminSpecialties()]);
      const major = specialties.find(item => item.code === specialty)?.major_specialty;
      const matching = items.filter((item): item is FrameworkItem => "domain_competencies" in item)
        .filter(item => !specialty || (!!major && item.major_specialty === major));
      setFrameworks(matching);
      const selected = matching.find(item => item.status === "PUBLISHED") || matching[0];
      setSelectedFrameworkId(selected?.id || "");
      setTreeData(null);
      if (selected) await loadTree(selected.id);
    } catch (err: unknown) {
      setMessage({ text: err instanceof Error ? err.message : "Lỗi tải danh sách khung năng lực", type: "error" });
    } finally {
      setLoadingList(false);
    }
  }, [specialty, loadTree]);

  useEffect(() => {
    const timer = setTimeout(() => { void loadFrameworks(); }, 0);
    return () => clearTimeout(timer);
  }, [loadFrameworks]);

  const handleOpenConfig = (node: TrainingTreeNode, key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    handleSelectNode(node, key);
    setShowConfigModal(true);
  };

  const toggleCollapse = (nodeKey: string) => {
    setCollapsedNodes((prev) => ({
      ...prev,
      [nodeKey]: !prev[nodeKey],
    }));
  };

  const handleSaveParams = async () => {
    if (!selectedNode) return;
    try {
      setSaving(true);
      setMessage(null);

      const irtData = selectedNode.kind === "framework" ? policyForm : nodeForm;

      await updateIRTConfig(selectedNode.kind, selectedNode.document_id, {
        node_code: selectedNode.code,
        irt: irtData,
        competency_code: selectedNode.competency_code || null,
      });

      notifyAdminSuccess("Cập nhật tham số đo lường IRT thành công!");
      setMessage({ text: "Cập nhật tham số đo lường IRT thành công!", type: "success" });
      setShowConfigModal(false);
      await loadTree(selectedFrameworkId);
    } catch (err: unknown) {
      const formatted = formatAdminError(err, "Lỗi lưu cấu hình IRT");
      notifyAdminError(err, "Lỗi lưu cấu hình IRT");
      setMessage({ text: `${formatted.title}: ${formatted.description}`, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (status: ContentStatus) => {
    if (!selectedNode || (selectedNode.kind !== "framework" && selectedNode.kind !== "topic")) return;
    try {
      setStatusUpdating(true);
      setMessage(null);
      await updateContentStatus(selectedNode.kind, selectedNode.document_id, status);
      notifyAdminSuccess(`Đã chuyển trạng thái sang ${status}!`);
      setMessage({ text: `Đã chuyển trạng thái sang ${status}!`, type: "success" });
      await loadTree(selectedFrameworkId);
    } catch (err: unknown) {
      const formatted = formatAdminError(err, "Lỗi cập nhật trạng thái");
      notifyAdminError(err, "Lỗi cập nhật trạng thái");
      setMessage({ text: `${formatted.title}: ${formatted.description}`, type: "error" });
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleCopyVersion = async () => {
    if (!selectedNode || (selectedNode.kind !== "framework" && selectedNode.kind !== "topic")) return;
    try {
      setCopying(true);
      setMessage(null);
      await copyTrainingTreeVersion(selectedNode.kind, selectedNode.document_id, selectedNode.kind === "topic" ? { code: `${selectedNode.code}-COPY-${Date.now().toString(36).toUpperCase()}` } : {});
      notifyAdminSuccess("Đã nhân bản phiên bản mới dạng DRAFT!");
      setMessage({ text: "Đã nhân bản phiên bản mới dạng DRAFT!", type: "success" });
      await loadFrameworks();
    } catch (err: unknown) {
      const formatted = formatAdminError(err, "Lỗi nhân bản phiên bản");
      notifyAdminError(err, "Lỗi nhân bản phiên bản");
      setMessage({ text: `${formatted.title}: ${formatted.description}`, type: "error" });
    } finally {
      setCopying(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || (deleteTarget.kind !== "framework" && deleteTarget.kind !== "topic")) return;
    setStatusUpdating(true);
    try {
      await deleteTrainingContent(deleteTarget.kind, deleteTarget.document_id);
      setDeleteTarget(null); setShowConfigModal(false); setSelectedNode(null); setTreeData(null);
      notifyAdminSuccess("Đã xóa bản nháp");
      if (deleteTarget.kind === "framework") await loadFrameworks();
      else await loadTree(selectedFrameworkId);
    } catch (err) { notifyAdminError(err, "Không thể xóa bản nháp"); }
    finally { setStatusUpdating(false); }
  };

  const renderNode = (node: TrainingTreeNode, depth = 0, parentKey = "") => {
    const key = `${parentKey}/${node.kind}-${node.document_id}-${node.code}`;
    const isSelected = selectedNodeKey === key;
    const isCollapsed = !!collapsedNodes[key];
    const hasChildren = node.children && node.children.length > 0;

    const getNodeIcon = () => {
      switch (node.kind) {
        case "framework":
          return <Layers className="w-4 h-4 text-[#0A3268] shrink-0" />;
        case "domain":
          return <Folder className="w-4 h-4 text-slate-700 shrink-0" />;
        case "competency":
          return <Target className="w-4 h-4 text-slate-600 shrink-0" />;
        case "topic":
          return <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
        default:
          return <span className="w-2 h-2 rounded-full bg-slate-300 shrink-0" />;
      }
    };

    return (
      <div key={key} className="select-none text-sm relative">
        {depth > 0 && (
          <div
            className="absolute top-0 bottom-0 border-l border-slate-200 pointer-events-none"
            style={{ left: `${(depth - 1) * 26 + 26}px` }}
          />
        )}
        <div
          onClick={() => handleSelectNode(node, key)}
          style={{ paddingLeft: `${depth * 26 + 16}px` }}
          className={`flex items-center justify-between py-3 pr-5 cursor-pointer border-b border-slate-100 transition-colors relative ${
            isSelected
              ? "bg-blue-50/70 text-blue-950 border-l-4 border-l-[#0A3268]"
              : "hover:bg-slate-50/80 text-slate-800"
          }`}
        >
          {depth > 0 && (
            <div
              className="absolute top-1/2 w-3.5 border-t border-slate-200 pointer-events-none"
              style={{ left: `${(depth - 1) * 26 + 26}px` }}
            />
          )}

          <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-4">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCollapse(key);
                }}
                className="p-1 hover:bg-slate-200/80 rounded-none text-slate-500 hover:text-slate-800 transition-colors cursor-pointer shrink-0"
              >
                {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            ) : (
              <span className="w-6 shrink-0" />
            )}

            {getNodeIcon()}

            <span
              className={`font-mono text-xs sm:text-sm px-2 py-0.5 rounded-none border shrink-0 ${
                node.kind === "framework"
                  ? "bg-blue-50 text-[#0A3268] border-blue-200 font-bold"
                  : node.kind === "topic"
                  ? "bg-slate-50 text-slate-600 border-slate-200 font-medium"
                  : "bg-slate-100 text-slate-700 border-slate-200 font-semibold"
              }`}
            >
              {node.code}
            </span>

            <span
              className={`leading-snug break-words whitespace-normal ${
                node.kind === "framework"
                  ? "text-base sm:text-lg font-bold text-slate-900"
                  : node.kind === "domain"
                  ? "text-base font-bold text-slate-900"
                  : node.kind === "competency"
                  ? "text-base font-semibold text-slate-900"
                  : "text-[15px] font-medium text-slate-800"
              }`}
            >
              {node.name}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {node.status && (
              <span
                className={`text-[11px] px-2 py-0.5 border uppercase font-bold rounded-none ${
                  node.status === "PUBLISHED"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : node.status === "DRAFT"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
              >
                {node.status === "PUBLISHED"
                  ? "Đã ban hành"
                  : node.status === "DRAFT"
                  ? "Bản nháp"
                  : "Đã lưu trữ"}
              </span>
            )}

            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => handleOpenConfig(node, key, e)}
                    className="h-8 px-2.5 text-xs font-semibold rounded-none border-slate-200 text-slate-700 hover:text-[#0A3268] hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer shadow-none"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                    <span>Chỉnh sửa IRT</span>
                  </Button>
                }
              />
              <TooltipContent side="top">Cấu hình tham số IRT</TooltipContent>
            </Tooltip>
          </div>
        </div>

        {hasChildren && !isCollapsed && (
          <div>
            {node.children!.map((child) => renderNode(child, depth + 1, key))}
          </div>
        )}
      </div>
    );
  };

  if (showConfigModal && selectedNode) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowConfigModal(false)}
              className="h-9 px-3 rounded-none border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 cursor-pointer font-medium"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Quay lại cây năng lực</span>
            </Button>
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-5 h-5 text-[#0A3268]" />
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  Cấu hình Tham số IRT & Thiết lập Node
                </h2>
                <p className="text-xs text-slate-500 font-medium">
                  {selectedNode.code} — {selectedNode.name}
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`text-xs px-2.5 py-1 uppercase font-bold border rounded-none ${
                selectedNode.status === "PUBLISHED"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : selectedNode.status === "DRAFT"
                  ? "bg-amber-50 text-amber-700 border-amber-200"
                  : "bg-slate-50 text-slate-500 border-slate-200"
              }`}
            >
              {selectedNode.status === "PUBLISHED"
                ? "Đã ban hành"
                : selectedNode.status === "DRAFT"
                ? "Bản nháp"
                : "Đã lưu trữ"}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowConfigModal(false)}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Đóng biểu mẫu
            </Button>
          </div>
        </div>

        <Card className="rounded-none border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
          {selectedNode.kind === "framework" ? (
            <div className="space-y-4">
              <div className="p-3.5 bg-blue-50/80 border border-blue-200 text-sm text-blue-950 space-y-1">
                <span className="font-bold">Chính sách đo lường tổng thể (IRTPolicy):</span>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Áp dụng cho toàn bộ khung năng lực để suy diễn Level theo EAP (Expected A Posteriori) và kiểm soát ngưỡng tin cậy posterior.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800">K Evidence gần nhất (k)</label>
                  <input
                    type="number"
                    placeholder="VD: 20"
                    value={policyForm.k}
                    onChange={(e) => setPolicyForm({ ...policyForm, k: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 text-sm rounded-none bg-white font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800">Min Evidence (min_evidence)</label>
                  <input
                    type="number"
                    placeholder="VD: 5"
                    value={policyForm.min_evidence}
                    onChange={(e) => setPolicyForm({ ...policyForm, min_evidence: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 text-sm rounded-none bg-white font-mono"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="irt-min-children" className="text-xs font-bold text-slate-800">Số node con có level tối thiểu (min_children)</label>
                  <input
                    id="irt-min-children"
                    type="number"
                    min={1}
                    step={1}
                    placeholder="Gợi ý: 2"
                    value={policyForm.min_children}
                    onChange={(e) => setPolicyForm({ ...policyForm, min_children: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 text-sm rounded-none bg-white font-mono"
                  />
                  <p className="text-xs text-slate-500">Gợi ý: 2. Nếu node cha có ít node con hơn, cần tất cả node con có level.</p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800">Ngưỡng xác suất q (0.5 - 1.0)</label>
                  <input
                    type="number"
                    step="0.05"
                    placeholder="VD: 0.8"
                    value={policyForm.q}
                    onChange={(e) => setPolicyForm({ ...policyForm, q: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 text-sm rounded-none bg-white font-mono"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-bold text-slate-800">SD Posterior tối đa (max_sd)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="VD: 0.5"
                    value={policyForm.max_sd}
                    onChange={(e) => setPolicyForm({ ...policyForm, max_sd: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 text-sm rounded-none bg-white font-mono"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="p-3.5 bg-slate-50 border border-slate-200 text-sm space-y-1 text-slate-800">
                <span className="font-bold">Tham số Latent IRT (IRTNode):</span>
                <p className="text-xs text-slate-500 font-mono">
                  Công thức: θ_con = λ × θ_cha + ε với ε ~ N(μ, σ²).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800">Loading (λ)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="VD: 1.0"
                    value={nodeForm.loading}
                    onChange={(e) => setNodeForm({ ...nodeForm, loading: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 text-sm font-mono rounded-none bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800">Mean (μ)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="VD: 0"
                    value={nodeForm.mean}
                    onChange={(e) => setNodeForm({ ...nodeForm, mean: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 text-sm font-mono rounded-none bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-800">SD (σ)</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="VD: 1.0"
                    value={nodeForm.sd}
                    onChange={(e) => setNodeForm({ ...nodeForm, sd: Number(e.target.value) })}
                    className="w-full h-10 px-3 border border-slate-300 text-sm font-mono rounded-none bg-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-800 block">
                  5 Ngưỡng Milestone Cutpoints (c1 &lt; c2 &lt; c3 &lt; c4 &lt; c5)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {nodeForm.cutpoints?.map((cut, idx) => (
                    <div key={idx} className="space-y-1">
                      <span className="text-[11px] font-mono font-semibold text-slate-500">c{idx + 1}</span>
                      <input
                        type="number"
                        step="0.25"
                        placeholder={`VD: ${[-2, -1, 0, 1, 2][idx]}`}
                        value={cut}
                        onChange={(e) => {
                          const nextCut = [...(nodeForm.cutpoints || [0, 0, 0, 0, 0])];
                          nextCut[idx] = Number(e.target.value);
                          setNodeForm({ ...nodeForm, cutpoints: nextCut });
                        }}
                        className="w-full h-9 px-2 border border-slate-300 text-xs font-mono rounded-none bg-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {(selectedNode.kind === "framework" || selectedNode.kind === "topic") && (
                <>
                  {selectedNode.status === "DRAFT" ? (
                    <Button
                      type="button"
                      disabled={statusUpdating}
                      onClick={() => handleUpdateStatus("PUBLISHED")}
                      className="h-10 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-none cursor-pointer disabled:opacity-50"
                    >
                      {statusUpdating ? "Đang xử lý..." : "Ban hành"}
                    </Button>
                  ) : selectedNode.status === "PUBLISHED" ? (
                    <Button
                      type="button"
                      disabled={statusUpdating}
                      onClick={() => handleUpdateStatus("ARCHIVED")}
                      className="h-10 px-4 bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold rounded-none cursor-pointer disabled:opacity-50"
                    >
                      {statusUpdating ? "Đang xử lý..." : "Lưu trữ"}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      disabled={statusUpdating}
                      onClick={() => handleUpdateStatus("PUBLISHED")}
                      className="h-10 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-none cursor-pointer"
                    >
                      Ban hành lại
                    </Button>
                  )}

                  {selectedNode.status === "DRAFT" && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={statusUpdating}
                      onClick={() => setDeleteTarget(selectedNode)}
                      className="h-10 rounded-none text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                    >
                      Xóa bản nháp
                    </Button>
                  )}

                  <Button
                    type="button"
                    disabled={copying}
                    onClick={handleCopyVersion}
                    className="h-10 px-4 border border-blue-300 bg-blue-50/70 hover:bg-blue-100 text-blue-900 text-xs font-bold rounded-none flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Copy className="w-4 h-4 text-blue-700" />
                    <span>{copying ? "Đang xử lý..." : "Tạo bản sao"}</span>
                  </Button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowConfigModal(false)}
                className="h-10 px-5 text-xs font-semibold rounded-none border-slate-300 hover:bg-slate-100 text-slate-700 cursor-pointer"
              >
                Đóng
              </Button>

              <Button
                type="button"
                disabled={saving || (selectedNode.status && selectedNode.status !== "DRAFT")}
                onClick={handleSaveParams}
                className="h-10 px-6 bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold rounded-none flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors shadow-xs"
                title={selectedNode.status && selectedNode.status !== "DRAFT" ? "Chỉ bản ghi ở trạng thái Bản nháp mới có thể sửa tham số" : ""}
              >
                <Save className="w-4 h-4" />
                <span>{saving ? "Đang lưu..." : "Lưu thay đổi tham số"}</span>
              </Button>
            </div>
          </div>
        </Card>

        <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open && !statusUpdating) setDeleteTarget(null); }}>
          <AlertDialogContent className="rounded-none">
            <AlertDialogHeader>
              <AlertDialogTitle>Xóa bản nháp?</AlertDialogTitle>
              <AlertDialogDescription>Xóa {deleteTarget?.name} ({deleteTarget?.code}). Chỉ bản nháp chưa bị ràng buộc tham chiếu được phép xóa.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={statusUpdating}>Hủy bỏ</AlertDialogCancel>
              <AlertDialogAction disabled={statusUpdating} onClick={e => { e.preventDefault(); void handleDelete(); }}>Xóa bản nháp</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <GitFork className="w-6 h-6 text-[#0A3268]" />
            <h1 className={`${specialty ? "text-xl" : "text-2xl"} font-extrabold text-slate-900 tracking-tight`}>
              {specialtyName || "Cấu trúc Khung Năng lực & Mô hình Đo lường IRT"}
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Mô hình hóa khung năng lực y khoa đa tầng và chuẩn hóa tham số đo lường IRT (Item Response Theory)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => loadFrameworks()}
            disabled={loadingTree || loadingList}
            className="rounded-none h-11 px-4 text-sm font-semibold gap-2 border-slate-300 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCw className={`w-4 h-4 ${loadingTree ? "animate-spin" : ""}`} />
            <span>Tải lại</span>
          </Button>
        </div>
      </div>

      {frameworks.length > 0 && <label className="flex flex-wrap items-center gap-3 text-sm font-semibold text-slate-700">Khung năng lực<select aria-label={`Khung năng lực ${specialtyName || ""}`} className="h-10 max-w-full rounded-none border border-slate-200 bg-white px-3 text-sm" value={selectedFrameworkId} disabled={loadingList || loadingTree} onChange={event => { setSelectedFrameworkId(event.target.value); void loadTree(event.target.value); }}>{frameworks.map(item => <option key={item.id} value={item.id}>{item.name} · v{item.version} · {item.status}</option>)}</select></label>}

      {message && (
        <div
          className={`p-4 text-sm flex items-center gap-2 border rounded-none ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-300"
              : "bg-rose-50 text-rose-800 border-rose-300"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          )}
          <span className="font-semibold">{message.text}</span>
        </div>
      )}

      <TooltipProvider delay={100}>
        <Card className="rounded-none border-slate-200 bg-white shadow-none overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Layers className="w-5 h-5 text-slate-700" />
              <span className="text-sm font-bold uppercase tracking-wider text-slate-900">
                Cấu trúc phân cấp Cây Đào tạo Toàn diện
              </span>
            </div>
            <span className="text-xs text-slate-500 font-medium">
              Bấm &quot;Chỉnh sửa IRT&quot; trên từng cấp bậc (Khung, Lĩnh vực, Năng lực, Chuyên đề) để cấu hình tham số
            </span>
          </div>

          <div className="max-h-[820px] overflow-auto divide-y divide-slate-100">
            {loadingTree || loadingList ? (
              <div className="py-24 flex flex-col items-center justify-center">
                <Spinner size={36} />
                <p className="text-sm text-slate-500 mt-3 font-medium">Đang tải cấu trúc cây phân cấp...</p>
              </div>
            ) : treeData ? (
              renderNode(treeData)
            ) : (
              <div className="p-12 text-center text-sm text-slate-500">
                Không có dữ liệu cây đào tạo cho khung năng lực này.
              </div>
            )}
          </div>
        </Card>
      </TooltipProvider>

      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open && !statusUpdating) setDeleteTarget(null); }}><AlertDialogContent className="rounded-none"><AlertDialogHeader><AlertDialogTitle>Xóa bản nháp?</AlertDialogTitle><AlertDialogDescription>Xóa {deleteTarget?.name} ({deleteTarget?.code}). Chỉ bản nháp chưa bị ràng buộc tham chiếu được phép xóa.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={statusUpdating}>Hủy bỏ</AlertDialogCancel><AlertDialogAction disabled={statusUpdating} onClick={e => { e.preventDefault(); void handleDelete(); }}>Xóa bản nháp</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>
  );
}
