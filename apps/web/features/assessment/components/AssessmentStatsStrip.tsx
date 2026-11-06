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
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs relative overflow-hidden group hover:border-slate-300 transition-all">
        <div className="absolute top-0 left-0 w-1.5 h-full bg-[#0A3268]" />
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Tiến độ khảo thí
        </span>
        <div className="flex items-baseline gap-2 mt-2">
          <span className="text-3xl font-extrabold text-slate-900 tracking-tight">
            {completedCount}
          </span>
          <span className="text-xs text-slate-500 font-medium">/ {totalTests} bài</span>
        </div>
        <p className="text-xs text-slate-400 mt-1">Bài thi và ca bệnh đã hoàn tất</p>
      </div>

      <div className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs relative overflow-hidden group hover:border-slate-300 transition-all">
        <div className="absolute top-0 left-0 w-1.5 h-full bg-blue-600" />
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Điểm số trung bình
        </span>
        <div className="flex items-baseline gap-2 mt-2">
          <span className="text-3xl font-extrabold text-blue-700 tracking-tight">
            {averageScore !== null ? `${averageScore}` : "--"}
          </span>
          <span className="text-xs text-slate-500 font-medium">/ 10 điểm</span>
        </div>
        <p className="text-xs text-slate-400 mt-1">Điểm đánh giá tích lũy</p>
      </div>
    </div>
  );
}
