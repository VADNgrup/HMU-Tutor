import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";
import { LearningPathStepResponse } from "../types/dashboard.types";

interface LearningPathCardProps {
  steps: LearningPathStepResponse[];
  loading: boolean;
}

export function LearningPathCard({ steps, loading }: LearningPathCardProps) {
  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-none h-full min-h-[480px] flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between py-4 px-5 border-b border-slate-100">
        <div>
          <CardTitle className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Lộ trình học tập đề xuất
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Mục tiêu đào tạo và chuyên đề do bộ môn chỉ định
          </p>
        </div>
        <Link
          href="/assessment"
          className="text-xs text-blue-600 font-medium hover:underline"
        >
          Xem tất cả
        </Link>
      </CardHeader>

      <CardContent className="flex-1 p-5 flex flex-col justify-center">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner size={32} />
          </div>
        ) : steps.length === 0 ? (
          <div className="p-8 text-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 space-y-3 h-full flex flex-col items-center justify-center">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                Chưa có nhiệm vụ học tập được giao
              </p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                Giảng viên phụ trách bộ môn sẽ cập nhật lộ trình rèn luyện lâm sàng theo định kỳ khóa học.
              </p>
            </div>
            <div className="pt-2">
              <Link
                href="/assessment"
                className="inline-flex items-center text-xs font-semibold text-blue-600 hover:text-blue-700 bg-white px-4 py-2 rounded-lg border border-slate-200 shadow-2xs hover:bg-slate-50 transition-colors"
              >
                Vào làm bài kiểm tra lý thuyết
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {steps.map((step, idx) => (
              <div
                key={step.id || idx}
                className="p-3.5 rounded-lg border border-slate-200 bg-white hover:border-slate-300 transition-colors flex items-center justify-between"
              >
                <div className="space-y-0.5 min-w-0 pr-3">
                  <p className="text-sm font-semibold text-slate-800 truncate">
                    {step.content?.title || `Chuyên đề đào tạo ${step.step_order}`}
                  </p>
                  <p className="text-xs text-slate-400">
                    Phân hệ: {step.content?.topic || "Nội khoa lâm sàng"}
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded shrink-0">
                  {step.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
