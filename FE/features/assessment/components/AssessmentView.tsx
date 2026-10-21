"use client";

import { Spinner } from "@/components/common/Spinner";
import { useAssessmentData } from "../hooks/useAssessmentData";
import { AssessmentStatsStrip } from "./AssessmentStatsStrip";
import { AssessmentCard } from "./AssessmentCard";
import { AssessmentGuidelinesBanner } from "./AssessmentGuidelinesBanner";

export function AssessmentView() {
  const { tests, completedCount, averageScore, loading } = useAssessmentData();

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      <div className="space-y-1">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
          Đánh giá và ôn luyện
        </h1>
        <p className="text-sm text-slate-500">
          Hệ thống khảo thí trắc nghiệm lý thuyết y khoa chuẩn hóa theo từng chuyên đề
        </p>
      </div>

      <AssessmentStatsStrip
        completedCount={completedCount}
        averageScore={averageScore}
        totalTests={tests.length}
      />

      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-900">
              Danh mục bài thi tuyển chọn
            </h2>
            <p className="text-xs text-slate-500">
              Được cấu trúc theo chuẩn kiểm tra năng lực y khoa và chứng chỉ hành nghề
            </p>
          </div>
          <span className="hidden sm:inline-flex text-xs font-medium text-slate-500 bg-slate-100 px-3 py-1.5 rounded-full">
            Đồng bộ tiêu chuẩn CCHN 2026
          </span>
        </div>

        {loading ? (
          <Spinner text="Đang đồng bộ danh mục bài thi từ hệ thống..." />
        ) : tests.length === 0 ? (
          <div className="p-12 text-center rounded-2xl border border-dashed border-slate-200 bg-white space-y-2">
            <p className="text-base font-semibold text-slate-700">
              Hiện chưa có bài thi lý thuyết nào được mở
            </p>
            <p className="text-xs text-slate-400">
              Giảng viên hoặc Quản trị viên chưa kích hoạt bộ đề thi cho đợt khảo thí này.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {tests.map((test) => (
              <AssessmentCard key={test.id} test={test} />
            ))}
          </div>
        )}
      </div>

      <AssessmentGuidelinesBanner />
    </div>
  );
}
