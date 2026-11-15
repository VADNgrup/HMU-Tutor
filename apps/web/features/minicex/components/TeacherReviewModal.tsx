"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Check, Edit3, MessageSquare, History, User } from "lucide-react";
import {
  CAResultResponse,
  CAInteractionItem,
  CASessionDetailResponse,
} from "@/features/minicex/types/mini-cex.types";
import { reevaluateAssessment } from "@/features/minicex/services/mini-cex.api";

interface TeacherReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: CASessionDetailResponse;
  result: CAResultResponse | null;
  interactions: CAInteractionItem[];
  onResultUpdated?: (updated: CAResultResponse) => void;
}

export function TeacherReviewModal({
  open,
  onOpenChange,
  session,
  result,
  interactions,
  onResultUpdated,
}: TeacherReviewModalProps) {
  const [activeTab, setActiveTab] = useState<"rubric" | "interactions" | "history">("rubric");
  const [editingCriteria, setEditingCriteria] = useState<
    Record<string, { level: number; detail: string }>
  >({});
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleLevelChange = (code: string, newLevel: number) => {
    setEditingCriteria((prev) => ({
      ...prev,
      [code]: {
        level: newLevel,
        detail: prev[code]?.detail || "",
      },
    }));
  };

  const handleDetailChange = (code: string, detail: string) => {
    setEditingCriteria((prev) => ({
      ...prev,
      [code]: {
        level: prev[code]?.level ?? 3,
        detail,
      },
    }));
  };

  const handleSaveReevaluation = async () => {
    if (!result || Object.keys(editingCriteria).length === 0) return;
    setSubmitting(true);
    setSuccessMsg(null);
    try {
      const criteriaPayload = Object.entries(editingCriteria).map(([code, item]) => ({
        criterion_code: code,
        level: item.level,
        detail: item.detail.trim() || undefined,
      }));

      const updated = await reevaluateAssessment(session.id, {
        expected_version: result.version || 1,
        criteria: criteriaPayload,
      });

      setSuccessMsg("Cập nhật tái lượng giá thành công!");
      setEditingCriteria({});
      onResultUpdated?.(updated);
    } catch {
      //
    } finally {
      setSubmitting(false);
    }
  };

  const criteriaList = result?.criterion_levels || [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] sm:max-w-4xl lg:max-w-5xl xl:max-w-6xl max-h-[90vh] overflow-hidden flex flex-col p-6 rounded-3xl bg-white border border-slate-200">
        <DialogHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <DialogTitle className="text-lg font-bold text-slate-900">
                Hội chẩn &amp; Chấm phúc khảo (Teacher Review)
              </DialogTitle>
              <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-xs">
                {session.assessment_type}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Mã phiên: <span className="font-mono">{session.code || session.id}</span> • Trạng thái:{" "}
              <span className="font-semibold text-slate-700">{session.status}</span>
            </p>
          </div>
        </DialogHeader>

        {/* Tab bar */}
        <div className="flex items-center gap-2 border-b border-slate-100 pt-2 pb-2">
          <Button
            size="sm"
            variant={activeTab === "rubric" ? "default" : "ghost"}
            onClick={() => setActiveTab("rubric")}
            className="rounded-xl text-xs font-semibold h-8 gap-1.5"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Lượng giá Rubric ({criteriaList.length})
          </Button>

          <Button
            size="sm"
            variant={activeTab === "interactions" ? "default" : "ghost"}
            onClick={() => setActiveTab("interactions")}
            className="rounded-xl text-xs font-semibold h-8 gap-1.5"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Nhật ký tương tác ({interactions.length})
          </Button>

          {result?.revisions && result.revisions.length > 0 && (
            <Button
              size="sm"
              variant={activeTab === "history" ? "default" : "ghost"}
              onClick={() => setActiveTab("history")}
              className="rounded-xl text-xs font-semibold h-8 gap-1.5"
            >
              <History className="h-3.5 w-3.5" />
              Lịch sử sửa điểm ({result.revisions.length})
            </Button>
          )}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1 text-xs">
          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 font-semibold flex items-center gap-2">
              <Check className="h-4 w-4" />
              <span>{successMsg}</span>
            </div>
          )}

          {activeTab === "rubric" && (
            <div className="space-y-4">
              <p className="text-slate-500 text-[11px]">
                Giảng viên có thể điều chỉnh mức độ đánh giá (Level 1 - 4) và ghi chú lý do điều chỉnh cho từng tiêu chí rubric.
              </p>

              <div className="space-y-4">
                {criteriaList.map((crit) => {
                  const draftItem = editingCriteria[crit.criterion_code];
                  const currentLevel = draftItem?.level ?? crit.level ?? 1;
                  const isModified = draftItem !== undefined;

                  return (
                    <div
                      key={crit.criterion_code}
                      className={`p-4 rounded-2xl border transition-all ${
                        isModified ? "border-blue-400 bg-blue-50/30" : "border-slate-200 bg-slate-50/50"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                        <div>
                          <span className="font-semibold text-slate-900 text-sm">{crit.criterion_name}</span>
                          <span className="text-slate-500 font-mono text-xs ml-2">({crit.criterion_code})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {[1, 2, 3, 4].map((lvl) => (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => handleLevelChange(crit.criterion_code, lvl)}
                              className={`h-9 px-4 rounded font-semibold text-xs border transition-colors cursor-pointer ${
                                currentLevel === lvl
                                  ? "bg-blue-600 text-white border-blue-600"
                                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                              }`}
                            >
                              Level {lvl}
                            </button>
                          ))}
                        </div>
                      </div>

                      {crit.comment && (
                        <p className="text-slate-600 text-xs italic mt-2">
                          Nhận xét ban đầu: &ldquo;{crit.comment}&rdquo;
                        </p>
                      )}

                      <div className="mt-3 space-y-1">
                        <Label className="text-[11px] font-semibold text-slate-600">
                          Lý do giảng viên điều chỉnh (tùy chọn):
                        </Label>
                        <Textarea
                          rows={2}
                          placeholder="Nhập nhận xét / lý do thay đổi mức độ năng lực..."
                          value={draftItem?.detail ?? ""}
                          onChange={(e) => handleDetailChange(crit.criterion_code, e.target.value)}
                          className="rounded-xl border-slate-200 text-xs bg-white resize-y"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "interactions" && (
            <div className="space-y-3">
              {interactions.length === 0 ? (
                <p className="text-slate-400 italic text-center py-8">Chưa có nhật ký tương tác.</p>
              ) : (
                interactions.map((it) => {
                  const isLearner = it.actor === "LEARNER" || it.source_type === "LEARNER";
                  const contentStr =
                    typeof it.content === "string" ? it.content : JSON.stringify(it.content || "");

                  return (
                    <div
                      key={it.id}
                      className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                        isLearner
                          ? "bg-blue-50/70 border-blue-200 ml-8 text-blue-950"
                          : "bg-white border-slate-200 mr-8 text-slate-800"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 mb-1">
                        <span className="flex items-center gap-1.5">
                          <User className="h-3 w-3" />
                          {isLearner ? "Học viên (Resident)" : "Hệ thống / Giảng viên"}
                        </span>
                        <span className="font-mono">{it.interaction_type}</span>
                      </div>
                      <p className="whitespace-pre-wrap">{contentStr}</p>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === "history" && result?.revisions && (
            <div className="space-y-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Tiêu chí</TableHead>
                    <TableHead className="text-xs text-center">Level cũ</TableHead>
                    <TableHead className="text-xs text-center">Level mới</TableHead>
                    <TableHead className="text-xs">Lý do điều chỉnh</TableHead>
                    <TableHead className="text-xs text-right">Thời gian</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.revisions.map((rev, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-semibold text-xs">{rev.criterion_code}</TableCell>
                      <TableCell className="text-center font-mono text-xs">
                        {rev.previous_level ? `Level ${rev.previous_level}` : "Chưa có"}
                      </TableCell>
                      <TableCell className="text-center font-bold text-blue-700 text-xs">
                        Level {rev.level}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">{rev.detail || "—"}</TableCell>
                      <TableCell className="text-right text-[11px] text-slate-400 font-mono">
                        {rev.revised_at ? new Date(rev.revised_at).toLocaleString("vi-VN") : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {activeTab === "rubric" && (
          <DialogFooter className="pt-3 border-t border-slate-100 flex flex-row items-center justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl h-10 px-4 text-xs font-semibold"
            >
              Đóng
            </Button>
            <Button
              onClick={handleSaveReevaluation}
              disabled={submitting || Object.keys(editingCriteria).length === 0}
              className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl h-10 px-5 text-xs font-semibold shadow-none cursor-pointer"
            >
              {submitting ? "Đang lưu..." : `Lưu đánh giá (${Object.keys(editingCriteria).length})`}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
