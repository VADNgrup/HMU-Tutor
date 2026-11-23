export function AssessmentGuidelinesBanner() {
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 sm:p-5 rounded-xl border border-slate-200 bg-white gap-4 text-xs">
      <div>
        <h4 className="font-bold text-slate-900 text-sm">
          Quy chuẩn Khảo thí Y khoa HMU 2026
        </h4>
        <p className="text-slate-500 mt-0.5 leading-relaxed">
          Các bài đánh giá lâm sàng được đánh giá theo năng lực và biểu đạt kết quả trên form CBD hoặc Mini-CEX.
        </p>
      </div>
      <span className="shrink-0 font-medium text-slate-700 px-3 py-1 rounded bg-slate-100 border border-slate-200">
        Chuẩn đào tạo CCHN
      </span>
    </div>
  );
}
