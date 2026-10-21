export function AssessmentGuidelinesBanner() {
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-6 rounded-2xl border border-slate-200/80 bg-white shadow-xs gap-4">
      <div>
        <h4 className="text-sm font-bold text-slate-900">
          Quy chuẩn Khảo thí Y khoa HMU 2026
        </h4>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
          Tất cả các bài đánh giá lý thuyết và lâm sàng được đối chiếu trực tiếp theo Rubric chuẩn Bộ Y tế và chuẩn đào tạo Bác sĩ Y khoa Quốc tế WFME.
        </p>
      </div>
      <span className="shrink-0 text-xs font-medium text-slate-600 px-3 py-1.5 rounded-lg bg-slate-100">
        Chuẩn đào tạo CCHN
      </span>
    </div>
  );
}
