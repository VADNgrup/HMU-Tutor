"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";
import { LearningPathStepResponse } from "../types/advisor.types";

interface LearningPathPlanProps {
  steps: LearningPathStepResponse[];
  loading: boolean;
}

export function LearningPathPlan({ steps, loading }: LearningPathPlanProps) {
  return (
    <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between pb-4">
        <div>
          <CardTitle className="text-lg font-bold text-slate-900">
            Lộ trình học tập & Đề xuất ôn tập
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Các chủ đề kiến thức và kỹ năng lâm sàng trọng tâm được AI và giảng viên khuyến nghị bồi dưỡng
          </p>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Spinner text="Đang tải lộ trình học..." />
        ) : steps.length === 0 ? (
          <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 space-y-2">
            <p className="text-sm font-medium text-slate-700">Chưa có nhiệm vụ học tập chỉ định</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Lộ trình rèn luyện cá nhân hóa sẽ được cố vấn cập nhật liên tục dựa theo kết quả các bài kiểm tra của bạn.
            </p>
            <div className="pt-2">
              <Link
                href="/assessment"
                className="inline-flex items-center text-xs font-semibold text-blue-600 hover:text-blue-700 bg-white px-3.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs hover:bg-slate-50 transition-colors"
              >
                Luyện trắc nghiệm lý thuyết
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {steps.map((step) => {
              const title = step.content?.title || step.content?.topic || `Chuyên đề ${step.step_order}`;
              const desc = step.content?.description || step.reason || "Mục tiêu học tập cần hoàn thành";
              const isMastered = step.status === "MASTERED";
              const isInProgress = step.status === "IN_PROGRESS";

              return (
                <div
                  key={step.id}
                  className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{title}</span>
                      <span className="text-[11px] text-slate-400 font-mono">#Bước {step.step_order}</span>
                    </div>
                    <p className="text-slate-500 leading-relaxed">{desc}</p>
                    {step.content?.focus_areas && step.content.focus_areas.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {step.content.focus_areas.map((fa, i) => (
                          <span
                            key={i}
                            className="bg-white border border-slate-200 px-2 py-0.5 rounded text-[11px] text-slate-600"
                          >
                            {fa}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-md font-medium text-[11px] ${
                        isMastered
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                          : isInProgress
                          ? "bg-blue-50 text-blue-700 border border-blue-200/60"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {step.status === "MASTERED"
                        ? "Đã hoàn thành"
                        : step.status === "IN_PROGRESS"
                        ? "Đang học"
                        : "Chờ thực hiện"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
