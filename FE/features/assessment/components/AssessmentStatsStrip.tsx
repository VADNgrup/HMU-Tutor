interface AssessmentStatsStripProps {
  completedCount: number;
  averageScore: string | null;
  totalTests: number;
}

export function AssessmentStatsStrip({
  completedCount,
  averageScore,
  totalTests,
}: AssessmentStatsStripProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
      <div className="p-6 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Tiến độ khảo thí
        </span>
        <div className="flex items-baseline gap-1.5 mt-2">
          <span className="text-3xl font-bold text-slate-900">{completedCount}</span>
          <span className="text-sm font-medium text-slate-400">/ {totalTests} bài</span>
        </div>
        <p className="text-xs text-slate-500 mt-1">Bài kiểm tra đã hoàn thành</p>
      </div>

      <div className="p-6 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Điểm số trung bình
        </span>
        <div className="flex items-baseline gap-1.5 mt-2">
          <span className="text-3xl font-bold text-slate-900">
            {averageScore !== null ? `${averageScore}` : "--"}
          </span>
          <span className="text-sm font-medium text-slate-400">/ 10 điểm</span>
        </div>
        <p className="text-xs text-slate-500 mt-1">Điểm tích lũy các đợt thi</p>
      </div>

      <div className="p-6 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
          Chuẩn khảo thí
        </span>
        <div className="flex items-baseline gap-1.5 mt-2">
          <span className="text-3xl font-bold text-slate-900">100%</span>
          <span className="text-sm font-medium text-slate-400">Y Hà Nội</span>
        </div>
        <p className="text-xs text-slate-500 mt-1">Đồng bộ chuẩn Bộ Y tế & CCHN</p>
      </div>
    </div>
  );
}
