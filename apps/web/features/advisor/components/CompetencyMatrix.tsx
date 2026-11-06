"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/common/Spinner";
import { TopicCompetency } from "../hooks/useAdvisorData";

interface CompetencyMatrixProps {
  competencies: TopicCompetency[];
  loading: boolean;
}

export function CompetencyMatrix({ competencies, loading }: CompetencyMatrixProps) {
  return (
    <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between pb-4">
        <div>
          <CardTitle className="text-lg font-bold text-slate-900">
            Hồ sơ năng lực chuyên đề Y khoa
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Phân tích điểm mạnh, điểm yếu và mức độ thành thạo qua các bài đánh giá lý thuyết & lâm sàng
          </p>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Spinner text="Đang phân tích hồ sơ năng lực..." />
        ) : competencies.length === 0 ? (
          <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 space-y-2">
            <p className="text-sm font-medium text-slate-700">Chưa có dữ liệu đánh giá năng lực</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Hãy hoàn thành các bài thi trắc nghiệm hoặc trạm ca bệnh để hệ thống tự động tổng hợp biểu đồ năng lực.
            </p>
            <div className="pt-2">
              <Link
                href="/assessment"
                className="inline-flex items-center text-xs font-semibold text-blue-600 hover:text-blue-700 bg-white px-3.5 py-1.5 rounded-lg border border-slate-200 shadow-2xs hover:bg-slate-50 transition-colors"
              >
                Làm bài kiểm tra lý thuyết ngay
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {competencies.map((comp) => {
              const isNeedsImprovement = comp.level === "Cần cải thiện";
              const isMastered = comp.level === "Nắm vững";

              return (
                <div
                  key={comp.topicCode}
                  className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">{comp.topicName}</h4>
                        <span className="text-[11px] font-mono text-slate-400">({comp.topicCode})</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Đã thực hiện {comp.totalAttempts} lượt làm bài • Điểm cao nhất: {comp.highestScore}/{comp.maxScore}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-medium px-2.5 py-0.5 rounded-md ${
                          isNeedsImprovement
                            ? "text-amber-700 bg-amber-50 border border-amber-200/60"
                            : isMastered
                            ? "text-emerald-700 bg-emerald-50 border border-emerald-200/60"
                            : "text-blue-700 bg-blue-50 border border-blue-200/60"
                        }`}
                      >
                        {comp.level}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Tỷ lệ chính xác & năng lực đáp ứng:</span>
                      <span className="font-bold text-slate-800">{comp.accuracyRate}%</span>
                    </div>
                    <div className="h-2 w-full bg-slate-200/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isNeedsImprovement
                            ? "bg-amber-500"
                            : isMastered
                            ? "bg-emerald-600"
                            : "bg-blue-600"
                        }`}
                        style={{ width: `${Math.max(comp.accuracyRate, 5)}%` }}
                      />
                    </div>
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
