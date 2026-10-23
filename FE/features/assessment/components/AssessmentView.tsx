"use client";

import { Spinner } from "@/components/common/Spinner";
import { useAssessmentData } from "../hooks/useAssessmentData";
import { AssessmentStatsStrip } from "./AssessmentStatsStrip";
import { AssessmentCard } from "./AssessmentCard";
import { MiniCexCard } from "./MiniCexCard";
import { useOsceRecords } from "@/features/osce/hooks/useOsceRecords";

export function AssessmentView() {
  const { tests, completedCount, averageScore, loading: loadingTests } = useAssessmentData();
  const { records, loading: loadingRecords } = useOsceRecords();

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Banner đầu trang mang sắc thái Y khoa HMU */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0A3268] to-[#1554A8] text-white p-6 sm:p-7 shadow-xs space-y-1.5 relative overflow-hidden">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          Đánh giá và ôn luyện
        </h1>
        <p className="text-xs sm:text-sm text-blue-100 max-w-2xl leading-relaxed">
          Trung tâm Khảo thí Đại học Y Hà Nội — Hệ thống khảo thí lý thuyết y khoa chuyên khoa và đánh giá năng lực khám lâm sàng Mini-CEX mô phỏng.
        </p>

        <svg
          className="pointer-events-none absolute -bottom-10 -right-10 h-64 w-64 text-white/5"
          viewBox="0 0 200 200"
          fill="currentColor"
        >
          <circle cx="100" cy="100" r="80" />
          <circle cx="100" cy="100" r="50" />
          <circle cx="100" cy="100" r="20" />
        </svg>
      </div>

      <AssessmentStatsStrip
        completedCount={completedCount}
        averageScore={averageScore}
        totalTests={tests.length + records.length}
      />

      {/* Danh mục bài thi lý thuyết */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-wider">
              Bài thi lý thuyết chuyên khoa
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            {tests.length} bài thi
          </span>
        </div>

        {loadingTests ? (
          <div className="py-12 flex justify-center">
            <Spinner size={32} />
          </div>
        ) : tests.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-white space-y-1">
            <p className="text-sm font-semibold text-slate-700">
              Hiện chưa có bài thi lý thuyết nào được mở
            </p>
            <p className="text-xs text-slate-400">
              Giảng viên hoặc Quản trị viên chưa kích hoạt bộ đề thi cho đợt khảo thí này.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {tests.map((test) => (
              <AssessmentCard key={test.id} test={test} />
            ))}
          </div>
        )}
      </div>

      {/* Danh mục ca bệnh lâm sàng Mini-CEX */}
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 uppercase tracking-wider">
              Ca bệnh lâm sàng Mini-CEX
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-mono">
            {records.length} ca bệnh
          </span>
        </div>

        {loadingRecords ? (
          <div className="py-12 flex justify-center">
            <Spinner size={32} />
          </div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-slate-200 bg-white space-y-1">
            <p className="text-sm font-semibold text-slate-700">
              Chưa có ca bệnh lâm sàng Mini-CEX nào được kích hoạt
            </p>
            <p className="text-xs text-slate-400">
              Giảng viên hoặc Quản trị viên chưa mở ca bệnh cho đợt khảo thí này.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {records.map((record) => (
              <MiniCexCard key={record.id} record={record} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
