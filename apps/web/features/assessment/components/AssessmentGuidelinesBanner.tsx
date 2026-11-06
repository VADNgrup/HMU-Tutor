export function AssessmentGuidelinesBanner() {
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 sm:p-5 rounded-xl border border-slate-200 bg-white gap-4 text-xs">
      <div>
        <h4 className="font-bold text-slate-900 text-sm">
          Quy chuẩn Khảo thí Y khoa HMU 2026
        </h4>
        <p className="text-slate-500 mt-0.5 leading-relaxed">
          Tất cả các bài đánh giá lý thuyết và lâm sàng được đối chiếu trực tiếp theo Rubric chuẩn Bộ Y tế và chuẩn đào tạo Bác sĩ Y khoa Quốc tế WFME.
        </p>
      </div>
      <span className="shrink-0 font-medium text-slate-700 px-3 py-1 rounded bg-slate-100 border border-slate-200">
        Chuẩn đào tạo CCHN
      </span>
    </div>
  );
}
