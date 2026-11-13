"use client";

import { useState, useEffect } from "react";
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
  FileCode,
  Tag,
  ShieldCheck,
  RotateCw,
} from "lucide-react";
import {
  fetchCompetencyFrameworks,
  fetchTrainingTree,
  updateIRTConfig,
  updateContentStatus,
  copyTrainingTreeVersion,
} from "../services/admin.api";
import {
  TrainingTreeNode,
  CompetencyFrameworkSummary,
  ContentStatus,
  IRTNodeConfig,
  IRTPolicyConfig,
} from "../types/admin.types";
import { Spinner } from "@/components/common/Spinner";

export function TrainingTreeManagement() {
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
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const [policyForm, setPolicyForm] = useState<IRTPolicyConfig>({
    model_version: "v1.0",
    k: 30,
    min_evidence: 5,
    q: 0.8,
    max_sd: 1.0,
  });

  const [nodeForm, setNodeForm] = useState<IRTNodeConfig>({
    loading: 1.0,
    mean: 0.0,
    sd: 1.0,
    cutpoints: [-1.5, -0.75, 0.0, 0.75, 1.5],
  });

  useEffect(() => {
    loadFrameworks();
  }, []);

  const loadFrameworks = async () => {
    try {
      setLoadingList(true);
      const res = await fetchCompetencyFrameworks(50, 0);
      setFrameworks(res.items || []);
      if (res.items && res.items.length > 0) {
        setSelectedFrameworkId(res.items[0].id);
        loadTree(res.items[0].id);
      }
    } catch (err: any) {
      setMessage({ text: err.message || "Lỗi tải danh sách khung năng lực", type: "error" });
    } finally {
      setLoadingList(false);
    }
  };

  const loadTree = async (frameworkId: string) => {
    if (!frameworkId) return;
    try {
      setLoadingTree(true);
      setMessage(null);
      const data = await fetchTrainingTree(frameworkId);
      setTreeData(data);
      if (data) {
        handleSelectNode(data, `framework-${data.document_id}-${data.code}`);
      }
    } catch (err: any) {
      setMessage({ text: err.message || "Lỗi tải cây đào tạo IRT", type: "error" });
    } finally {
      setLoadingTree(false);
    }
  };

  const toggleCollapse = (nodeKey: string) => {
    setCollapsedNodes((prev) => ({ ...prev, [nodeKey]: !prev[nodeKey] }));
  };

  const handleSelectNode = (node: TrainingTreeNode, nodeKey: string) => {
    setSelectedNode(node);
    setSelectedNodeKey(nodeKey);
    setMessage(null);
    if (node.kind === "framework") {
      const pol = node.irt as IRTPolicyConfig | null;
      setPolicyForm({
        model_version: pol?.model_version || "v1.0",
        k: pol?.k ?? 30,
        min_evidence: pol?.min_evidence ?? 5,
        q: pol?.q ?? 0.8,
        max_sd: pol?.max_sd ?? 1.0,
      });
    } else {
      const irtNode = node.irt as IRTNodeConfig | null;
      setNodeForm({
        loading: irtNode?.loading ?? 1.0,
        mean: irtNode?.mean ?? 0.0,
        sd: irtNode?.sd ?? 1.0,
        cutpoints: irtNode?.cutpoints && irtNode.cutpoints.length === 5 ? irtNode.cutpoints : [-1.5, -0.75, 0.0, 0.75, 1.5],
      });
    }
  };

  const handleSaveParams = async () => {
    if (!selectedNode || !treeData) return;
    try {
      setSaving(true);
      setMessage(null);

      let payloadIrt: any;
      if (selectedNode.kind === "framework") {
        payloadIrt = {
          model_version: policyForm.model_version,
          k: Number(policyForm.k),
          min_evidence: Number(policyForm.min_evidence),
          q: Number(policyForm.q),
          max_sd: Number(policyForm.max_sd),
        };
      } else {
        payloadIrt = {
          loading: Number(nodeForm.loading),
          mean: Number(nodeForm.mean),
          sd: Number(nodeForm.sd),
          cutpoints: (nodeForm.cutpoints || []).map(Number),
        };
      }

      await updateIRTConfig(selectedNode.kind, selectedNode.document_id, {
        node_code: selectedNode.code,
        irt: payloadIrt,
        competency_ref: selectedNode.competency_ref,
      });

      setMessage({ text: "Cập nhật tham số IRT thành công!", type: "success" });
      await loadTree(selectedFrameworkId);
    } catch (err: any) {
      setMessage({ text: err.message || "Lỗi cập nhật tham số IRT", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (newStatus: ContentStatus) => {
    if (!selectedNode || (selectedNode.kind !== "framework" && selectedNode.kind !== "topic")) return;
    try {
      setStatusUpdating(true);
      setMessage(null);
      await updateContentStatus(selectedNode.kind, selectedNode.document_id, newStatus);
      setMessage({ text: `Đã đổi trạng thái sang ${newStatus}!`, type: "success" });
      await loadTree(selectedFrameworkId);
      await loadFrameworks();
    } catch (err: any) {
      setMessage({ text: err.message || "Lỗi chuyển trạng thái tài liệu", type: "error" });
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleCopyVersion = async () => {
    if (!selectedNode || (selectedNode.kind !== "framework" && selectedNode.kind !== "topic")) return;
    try {
      setCopying(true);
      setMessage(null);
      await copyTrainingTreeVersion(selectedNode.kind, selectedNode.document_id);
      setMessage({ text: "Đã nhân bản phiên bản mới dạng DRAFT!", type: "success" });
      await loadFrameworks();
    } catch (err: any) {
      setMessage({ text: err.message || "Lỗi nhân bản phiên bản", type: "error" });
    } finally {
      setCopying(false);
    }
  };

  const renderNode = (node: TrainingTreeNode, depth = 0, parentKey = "") => {
    const key = `${parentKey}/${node.kind}-${node.document_id}-${node.code}`;
    const isSelected = selectedNodeKey === key;
    const isCollapsed = !!collapsedNodes[key];
    const hasChildren = node.children && node.children.length > 0;

    const kindBadgeColors: Record<string, string> = {
      framework: "bg-blue-100 text-blue-800 border-blue-200",
      domain: "bg-indigo-100 text-indigo-800 border-indigo-200",
      competency: "bg-teal-100 text-teal-800 border-teal-200",
      topic: "bg-amber-100 text-amber-800 border-amber-200",
    };

    const kindLabels: Record<string, string> = {
      framework: "Khung năng lực",
      domain: "Lĩnh vực",
      competency: "Năng lực",
      topic: "Chuyên đề",
    };

    return (
      <div key={key} className="select-none text-xs">
        <div
          onClick={() => handleSelectNode(node, key)}
          style={{ paddingLeft: `${depth * 18 + 8}px` }}
          className={`flex items-center justify-between py-2 pr-3 cursor-pointer border-b border-slate-100 transition-colors ${
            isSelected
              ? "bg-blue-50 font-semibold text-blue-900 border-l-4 border-l-blue-600"
              : "hover:bg-slate-50 text-slate-700"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {hasChildren ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCollapse(key);
                }}
                className="p-1 hover:bg-slate-200 rounded text-slate-500"
              >
                {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            ) : (
              <span className="w-5" />
            )}
            <span className={`text-[10px] uppercase font-bold px-1.5 py-0.5 border rounded-none ${kindBadgeColors[node.kind]}`}>
              {kindLabels[node.kind] || node.kind}
            </span>
            <span className="font-mono text-slate-500 font-bold">{node.code}</span>
            <span className="truncate max-w-[220px] text-slate-800">{node.name}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {node.status && (
              <span
                className={`text-[9px] px-1.5 py-0.2 border uppercase font-bold ${
                  node.status === "PUBLISHED"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : node.status === "DRAFT"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-slate-50 text-slate-500 border-slate-200"
                }`}
              >
                {node.status}
              </span>
            )}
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <GitFork className="h-6 w-6 text-[#0A3268]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Quản trị Cây Đào tạo & Cấu hình IRT
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Mô hình hóa năng lực đa tầng và tinh chỉnh tham số đo lường chuẩn hóa IRT (Item Response Theory)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedFrameworkId}
            onChange={(e) => {
              setSelectedFrameworkId(e.target.value);
              loadTree(e.target.value);
            }}
            disabled={loadingList || loadingTree}
            className="h-10 px-3 border border-slate-300 text-xs font-semibold rounded-none bg-white text-slate-800 outline-none focus:border-blue-600 max-w-xs truncate"
          >
            {frameworks.map((fw) => (
              <option key={fw.id} value={fw.id}>
                {fw.code} - {fw.name} ({fw.status || "DRAFT"})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => loadTree(selectedFrameworkId)}
            disabled={loadingTree}
            className="h-10 px-3.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loadingTree ? "animate-spin" : ""}`} />
            <span>Tải lại</span>
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`p-3 text-xs flex items-center gap-2 border ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {message.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-slate-700" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Cấu trúc phân cấp Cây Đào tạo
              </span>
            </div>
            <span className="text-[11px] text-slate-500 font-medium">
              Click vào node để xem & chỉnh sửa IRT
            </span>
          </div>

          <div className="max-h-[720px] overflow-y-auto divide-y divide-slate-100">
            {loadingTree ? (
              <div className="py-20 flex flex-col items-center justify-center">
                <Spinner size={32} />
              </div>
            ) : treeData ? (
              renderNode(treeData)
            ) : (
              <div className="p-8 text-center text-xs text-slate-500">
                Không có dữ liệu cây đào tạo cho khung năng lực này.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 shadow-2xs p-5 space-y-6">
          <div className="border-b border-slate-200 pb-3 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900">
                  Thông số IRT & Thiết lập Node
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedNode ? `${selectedNode.code} — ${selectedNode.name}` : "Chọn một node bên trái"}
              </p>
            </div>

            {selectedNode && (
              <span
                className={`text-[10px] px-2 py-0.5 uppercase font-bold border ${
                  selectedNode.status === "PUBLISHED"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : selectedNode.status === "DRAFT"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-slate-50 text-slate-500 border-slate-200"
                }`}
              >
                {selectedNode.status || "DRAFT"}
              </span>
            )}
          </div>

          {!selectedNode ? (
            <div className="py-16 text-center text-xs text-slate-400">
              Vui lòng chọn một node trong cây phân cấp để cấu hình tham số.
            </div>
          ) : selectedNode.kind === "framework" ? (
            <div className="space-y-4">
              <div className="p-3 bg-blue-50/70 border border-blue-200 text-xs text-blue-900 space-y-1">
                <span className="font-bold">Chính sách đo lường tổng thể (IRTPolicy):</span>
                <p className="text-[11px] leading-relaxed">
                  Áp dụng cho toàn bộ khung năng lực để suy diễn Level theo EAP (Expected A Posteriori) và kiểm soát ngưỡng tin cậy posterior.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Model Version</label>
                  <input
                    type="text"
                    value={policyForm.model_version}
                    onChange={(e) => setPolicyForm({ ...policyForm, model_version: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 text-xs rounded-none bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">K Evidence gần nhất (k)</label>
                  <input
                    type="number"
                    value={policyForm.k}
                    onChange={(e) => setPolicyForm({ ...policyForm, k: Number(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 text-xs rounded-none bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Min Evidence (min_evidence)</label>
                  <input
                    type="number"
                    value={policyForm.min_evidence}
                    onChange={(e) => setPolicyForm({ ...policyForm, min_evidence: Number(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 text-xs rounded-none bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Ngưỡng xác suất q (0.5 - 1.0)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={policyForm.q}
                    onChange={(e) => setPolicyForm({ ...policyForm, q: Number(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 text-xs rounded-none bg-white"
                  />
                </div>
                <div className="space-y-1 col-span-2">
                  <label className="text-xs font-bold text-slate-700">SD Posterior tối đa (max_sd)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={policyForm.max_sd}
                    onChange={(e) => setPolicyForm({ ...policyForm, max_sd: Number(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 text-xs rounded-none bg-white"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <span className="font-bold">Tham số Latent IRT (IRTNode):</span>
                <p className="text-[11px] leading-relaxed">
                  Công thức: <code className="font-mono text-blue-700 font-bold">&theta;_con = &lambda; &times; &theta;_cha + &epsilon;</code> với <code className="font-mono text-blue-700">&epsilon; ~ N(&mu;, &sigma;&sup2;)</code>.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Loading (&lambda;)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={nodeForm.loading}
                    onChange={(e) => setNodeForm({ ...nodeForm, loading: Number(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 text-xs rounded-none bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">Mean (&mu;)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={nodeForm.mean}
                    onChange={(e) => setNodeForm({ ...nodeForm, mean: Number(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 text-xs rounded-none bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">SD (&sigma;)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={nodeForm.sd}
                    onChange={(e) => setNodeForm({ ...nodeForm, sd: Number(e.target.value) })}
                    className="w-full h-9 px-3 border border-slate-300 text-xs rounded-none bg-white"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <label className="text-xs font-bold text-slate-700">
                  5 Ngưỡng Milestone Cutpoints (c1 &lt; c2 &lt; c3 &lt; c4 &lt; c5)
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <div key={idx} className="space-y-1">
                      <span className="text-[10px] text-slate-500 font-mono">c{idx + 1}</span>
                      <input
                        type="number"
                        step="0.25"
                        value={nodeForm.cutpoints?.[idx] ?? 0}
                        onChange={(e) => {
                          const nextCut = [...(nodeForm.cutpoints || [0, 0, 0, 0, 0])];
                          nextCut[idx] = Number(e.target.value);
                          setNodeForm({ ...nodeForm, cutpoints: nextCut });
                        }}
                        className="w-full h-8 px-2 border border-slate-300 text-xs font-mono rounded-none bg-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {selectedNode && (
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {(selectedNode.kind === "framework" || selectedNode.kind === "topic") && (
                  <>
                    {selectedNode.status === "DRAFT" ? (
                      <button
                        type="button"
                        disabled={statusUpdating}
                        onClick={() => handleUpdateStatus("PUBLISHED")}
                        className="h-9 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-none cursor-pointer disabled:opacity-50"
                      >
                        {statusUpdating ? "Đang xử lý..." : "Ban hành (PUBLISHED)"}
                      </button>
                    ) : selectedNode.status === "PUBLISHED" ? (
                      <button
                        type="button"
                        disabled={statusUpdating}
                        onClick={() => handleUpdateStatus("ARCHIVED")}
                        className="h-9 px-3 bg-slate-600 hover:bg-slate-700 text-white text-xs font-semibold rounded-none cursor-pointer disabled:opacity-50"
                      >
                        {statusUpdating ? "Đang xử lý..." : "Lưu trữ (ARCHIVED)"}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      disabled={copying}
                      onClick={handleCopyVersion}
                      className="h-9 px-3 border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-none flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copying ? "Đang tạo..." : "Nhân bản version mới"}</span>
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={saving || (selectedNode.status && selectedNode.status !== "DRAFT")}
                onClick={handleSaveParams}
                className="h-9 px-4 bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold rounded-none flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                title={selectedNode.status && selectedNode.status !== "DRAFT" ? "Chỉ tài liệu DRAFT mới có thể sửa" : ""}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? "Đang lưu..." : "Lưu thay đổi tham số IRT"}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
