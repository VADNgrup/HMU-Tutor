import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";
import { LearningPathStepResponse } from "../types/dashboard.types";

interface LearningPathCardProps {
  steps: LearningPathStepResponse[];
  loading: boolean;
}

export function LearningPathCard({ steps, loading }: LearningPathCardProps) {
  return (
    <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs h-full flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between pb-4">
        <div>
          <CardTitle className="text-lg font-bold text-slate-900">
            Lộ trình học tập đề xuất
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Các chuyên đề và mục tiêu học tập được hệ thống chỉ định
          </p>
        </div>
        <Link
          href="/assessment"
          className="text-xs text-blue-600 font-medium hover:underline"
        >
          Xem tất cả
        </Link>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col justify-center">
        {loading ? (
          <Spinner text="Đang tải lộ trình học..." />
        ) : steps.length === 0 ? (
          <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 space-y-2 h-full flex flex-col items-center justify-center">
            <p className="text-sm font-medium text-slate-700">
              Chưa có nhiệm vụ học tập nào được chỉ định
            </p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Giảng viên cố vấn học tập sẽ cấu hình lộ trình rèn luyện cá nhân hóa dựa trên kết quả thi của bạn.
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
          <div className="space-y-3">
            {steps.map((step) => {
              const title = step.content?.title || step.content?.topic || `Bước ${step.step_order}`;
              const desc = step.content?.description || step.reason || "Nhiệm vụ học tập cần hoàn thành";
              return (
                <div
                  key={step.id}
                  className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/40 hover:bg-slate-50 transition-colors"
                >
                  <div>
                    <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
                    <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
                  </div>
                  <Badge variant="outline" className="text-xs bg-white">
                    {step.status}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
