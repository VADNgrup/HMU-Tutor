"use client";

import React, { useState } from "react";
import {
  CompetencyTreeNode,
} from "../types/advisor.types";
import {
  ChevronRight,
  ChevronDown,
  Layers,
  BookOpen,
  Stethoscope,
  Award,
  CheckCircle2,
  FileCheck,
  MessageSquareQuote,
  Flame,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

interface CompetencyTreeGraphViewProps {
  tree: CompetencyTreeNode | null;
  onSelectTopic?: (topicCode: string) => void;
  onGoToLearningPath?: () => void;
}

export function CompetencyTreeGraphView({
  tree,
  onSelectTopic,
  onGoToLearningPath,
}: CompetencyTreeGraphViewProps) {
  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({});
  const [selectedNode, setSelectedNode] = useState<CompetencyTreeNode | null>(null);

  if (!tree) {
    return (
      <div className="p-12 text-center text-slate-500 border border-dashed border-slate-200 m-5">
        <Layers className="w-10 h-10 text-slate-300 mx-auto mb-2" />
        <p className="text-sm font-semibold text-slate-700">Chưa có dữ liệu cây năng lực</p>
        <p className="text-xs text-slate-400 mt-1">Cây năng lực sẽ hiển thị khi bạn được phân bổ chuyên khoa đào tạo.</p>
      </div>
    );
  }

  const toggleCollapse = (id: string) => {
    setCollapsedNodes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAll = () => setCollapsedNodes({});
  const collapseAll = () => {
    const collapsed: Record<string, boolean> = {};
    const traverse = (node: CompetencyTreeNode) => {
      collapsed[node.id] = true;
      node.children?.forEach(traverse);
    };
    tree.children?.forEach(traverse);
    setCollapsedNodes(collapsed);
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-50/40 relative">
      <div className="flex-1 flex flex-col h-full overflow-hidden border-r border-slate-200/80">
        <div className="px-5 py-3 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-[#0A3268]" />
            <div>
              <h4 className="text-sm font-extrabold text-slate-900 leading-tight">
                {tree.name}
              </h4>
              <p className="text-[11px] text-slate-400">
                Cây phân cấp: Miền năng lực (Domain) → Năng lực cốt lõi (Competency) → Chuyên đề (Topic)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={expandAll}
              className="px-2.5 py-1 text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Mở rộng tất cả
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="px-2.5 py-1 text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Thu gọn
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {tree.children?.map((domain, dIdx) => {
            const isDomainCollapsed = collapsedNodes[domain.id];
            return (
              <div
                key={domain.id}
                className="bg-white border border-slate-200 shadow-2xs transition-all overflow-hidden"
              >
                <div
                  onClick={() => toggleCollapse(domain.id)}
                  className="px-4 py-3 bg-slate-50/80 hover:bg-slate-100/80 border-b border-slate-200 flex items-center justify-between cursor-pointer select-none"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      className="p-1 text-slate-400 hover:text-slate-700 transition-colors"
                    >
                      {isDomainCollapsed ? (
                        <ChevronRight className="w-4 h-4 text-slate-600" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-600" />
                      )}
                    </button>
                    <span className="font-mono text-xs font-bold text-blue-800 bg-blue-100/70 border border-blue-200 px-2 py-0.5 shrink-0">
                      MIỀN {dIdx + 1}
                    </span>
                    <h5 className="text-sm font-bold text-slate-800 truncate">
                      {domain.name}
                    </h5>
                  </div>

                  <span className="text-xs font-semibold text-slate-400 shrink-0">
                    {domain.children?.length || 0} năng lực
                  </span>
                </div>

                {!isDomainCollapsed && (
                  <div className="divide-y divide-slate-100 bg-white">
                    {domain.children?.map((comp) => {
                      const isCompCollapsed = collapsedNodes[comp.id];
                      const isSelected = selectedNode?.id === comp.id;
                      const hasTopics = comp.children && comp.children.length > 0;
                      const isSkill = comp.competency_type === "SKILL";

                      return (
                        <div key={comp.id} className="text-xs">
                          <div
                            onClick={() => setSelectedNode(comp)}
                            className={`px-5 py-3 flex items-start justify-between gap-3 cursor-pointer transition-all ${
                              isSelected
                                ? "bg-blue-50/80 border-l-4 border-l-[#0A3268]"
                                : "hover:bg-slate-50/70"
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              {hasTopics ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleCollapse(comp.id);
                                  }}
                                  className="p-0.5 mt-0.5 text-slate-400 hover:text-slate-700"
                                >
                                  {isCompCollapsed ? (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              ) : (
                                <div className="w-4.5 shrink-0" />
                              )}

                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[10.5px] font-bold text-[#0A3268] bg-slate-100 px-1.5 py-0.2 border border-slate-200">
                                    {comp.code}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.2 uppercase ${
                                      isSkill
                                        ? "bg-teal-50 text-teal-700 border border-teal-200"
                                        : "bg-blue-50 text-blue-700 border border-blue-200"
                                    }`}
                                  >
                                    {isSkill ? "Kỹ năng (Mini-CEX / CBD)" : "Kiến thức (Lý thuyết)"}
                                  </span>
                                </div>
                                <p className="font-bold text-slate-800 leading-snug">
                                  {comp.name}
                                </p>
                              </div>
                            </div>

                            <div className="shrink-0 text-right space-y-0.5">
                              <span className="inline-block px-2 py-0.5 text-[11px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                {comp.level ? `Mức ${comp.level}/5` : "Chưa lượng giá"}
                              </span>
                              {hasTopics && (
                                <span className="block text-[10px] text-slate-400">
                                  {comp.children.length} chuyên đề
                                </span>
                              )}
                            </div>
                          </div>

                          {hasTopics && !isCompCollapsed && (
                            <div className="pl-12 pr-4 py-2 bg-slate-50/50 space-y-1.5 border-t border-slate-100/80">
                              {comp.children.map((topic) => {
                                const isTopicSelected = selectedNode?.id === topic.id;
                                return (
                                  <div
                                    key={topic.id}
                                    onClick={() => setSelectedNode(topic)}
                                    className={`p-2.5 bg-white border flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                                      isTopicSelected
                                        ? "border-[#0A3268] shadow-xs ring-1 ring-[#0A3268]"
                                        : "border-slate-200 hover:border-blue-400"
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <BookOpen className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                        {topic.code}
                                      </span>
                                      <span className="font-semibold text-slate-800 truncate">
                                        {topic.name}
                                      </span>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                      {(topic.theory_tests_count ?? 0) > 0 && (
                                        <span className="px-1.5 py-0.2 text-[10px] bg-blue-50 text-blue-700 font-bold border border-blue-200">
                                          {topic.theory_tests_count} test
                                        </span>
                                      )}
                                      {(topic.minicex_count ?? 0) > 0 && (
                                        <span className="px-1.5 py-0.2 text-[10px] bg-teal-50 text-teal-700 font-bold border border-teal-200">
                                          {topic.minicex_count} Mini-CEX
                                        </span>
                                      )}
                                      {(topic.cbd_count ?? 0) > 0 && (
                                        <span className="px-1.5 py-0.2 text-[10px] bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
                                          {topic.cbd_count} CBD
                                        </span>
                                      )}
                                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {selectedNode && (
        <div className="w-80 sm:w-96 bg-white border-l border-slate-200 flex flex-col h-full shrink-0 shadow-lg animate-in slide-in-from-right duration-150">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-start justify-between">
            <div className="space-y-1 min-w-0 pr-2">
              <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-100/70 px-1.5 py-0.5 border border-blue-200">
                {selectedNode.type === "competency"
                  ? "NĂNG LỰC CHUẨN ĐẦU RA"
                  : selectedNode.type === "topic"
                  ? "CHUYÊN ĐỀ BÀI HỌC"
                  : "MIỀN NĂNG LỰC"}
              </span>
              <h4 className="text-sm font-bold text-slate-900 leading-snug break-words">
                {selectedNode.name}
              </h4>
              <span className="font-mono text-[11px] text-slate-400 block">
                Mã: {selectedNode.code}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedNode(null)}
              className="text-slate-400 hover:text-slate-700 p-1 font-bold text-sm"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Bậc đánh giá hiện tại:</span>
                <span className="font-mono font-bold text-[#0A3268]">
                  {selectedNode.level ? `Mức ${selectedNode.level}/5` : "Chưa đánh giá"}
                </span>
              </div>
              <div className="w-full bg-slate-200 h-2">
                <div
                  className="bg-[#0A3268] h-full"
                  style={{ width: `${Math.min(100, ((selectedNode.level || 0) / 5) * 100)}%` }}
                />
              </div>
            </div>

            {selectedNode.type === "competency" && selectedNode.children && (
              <div className="space-y-2">
                <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                  Chuyên đề kiến thức ({selectedNode.children.length})
                </span>
                <div className="space-y-1.5">
                  {selectedNode.children.length === 0 ? (
                    <p className="text-slate-400 italic">Chưa có bài học nào gán vào năng lực này.</p>
                  ) : (
                    selectedNode.children.map((t) => (
                      <div
                        key={t.id}
                        className="p-2 bg-slate-50 border border-slate-200 space-y-0.5"
                      >
                        <p className="font-semibold text-slate-800">{t.name}</p>
                        <span className="font-mono text-[10px] text-slate-400">{t.code}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {selectedNode.type === "topic" && (
              <div className="space-y-3">
                <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                  Bài kiểm tra & Ca lâm sàng mở khóa
                </span>
                <div className="space-y-2">
                  <Link
                    href="/danh-gia"
                    className="block p-3 bg-blue-50/60 border border-blue-200 hover:border-blue-500 transition-colors"
                  >
                    <div className="flex items-center gap-2 font-bold text-blue-900">
                      <FileCheck className="w-4 h-4 text-blue-700" />
                      <span>Trắc nghiệm lý thuyết</span>
                    </div>
                    <p className="text-[11px] text-blue-700 mt-0.5">
                      Đo lường kiến thức nền tảng của chuyên đề {selectedNode.code}.
                    </p>
                  </Link>

                  <Link
                    href="/danh-gia"
                    className="block p-3 bg-teal-50/60 border border-teal-200 hover:border-teal-500 transition-colors"
                  >
                    <div className="flex items-center gap-2 font-bold text-teal-900">
                      <Stethoscope className="w-4 h-4 text-teal-700" />
                      <span>Khám lâm sàng ảo (Mini-CEX)</span>
                    </div>
                    <p className="text-[11px] text-teal-700 mt-0.5">
                      Thực hành kỹ năng hỏi bệnh và khám trên người bệnh ảo.
                    </p>
                  </Link>

                  <Link
                    href="/danh-gia"
                    className="block p-3 bg-indigo-50/60 border border-indigo-200 hover:border-indigo-500 transition-colors"
                  >
                    <div className="flex items-center gap-2 font-bold text-indigo-900">
                      <MessageSquareQuote className="w-4 h-4 text-indigo-700" />
                      <span>Biện luận ca bệnh (CBD)</span>
                    </div>
                    <p className="text-[11px] text-indigo-700 mt-0.5">
                      Vấn đáp lập luận chẩn đoán phân biệt và kế hoạch điều trị.
                    </p>
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedNode(null)}
              className="text-xs rounded-none"
            >
              Đóng
            </Button>
            <Link href="/danh-gia">
              <Button
                type="button"
                size="sm"
                className="bg-[#0A3268] hover:bg-blue-900 text-white font-bold text-xs rounded-none flex items-center gap-1.5"
              >
                <span>Vào lượng giá</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
