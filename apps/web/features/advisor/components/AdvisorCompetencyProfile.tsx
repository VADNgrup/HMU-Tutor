import { LearningProfileResponse } from "../types/advisor.types";
import { Spinner } from "@/components/common/Spinner";

const statusLabels: Record<string, string> = {
  uncalibrated: "Chưa có cấu hình đánh giá",
  insufficient_evidence: "Chưa đủ dữ liệu đánh giá",
  insufficient_precision: "Chưa đủ độ tin cậy để xác định level",
  below_first_milestone: "Chưa đạt mức 1",
  estimated: "Đã ước lượng năng lực",
};

export function AdvisorCompetencyProfile({ profile, loading, error }: {
  profile: LearningProfileResponse | null; loading: boolean; error: string;
}) {
  const frameworks = profile?.framework_progress || [];
  return <div className="p-5 rounded-none border border-slate-200 bg-white shadow-none space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
      <div className="space-y-0.5">
        <h3 className="text-base sm:text-lg font-bold text-slate-900">Ma trận năng lực hiện tại</h3>
        <p className="text-xs sm:text-sm text-slate-500">Các miền năng lực và level từ hồ sơ học tập của bạn</p>
      </div>
      {profile?.updated_at && <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-1 border border-slate-200">Cập nhật: {new Date(profile.updated_at).toLocaleDateString('vi-VN')}</span>}
    </div>
    {loading ? <Spinner text="Đang tải hồ sơ năng lực..." /> : error ? <p role="alert" className="text-sm text-red-600">{error}</p> : !frameworks.some((framework) => framework.domain_competencies?.length) ? <p className="py-6 text-sm text-slate-500 text-center">Chưa có dữ liệu miền năng lực.</p> : frameworks.map((framework) => <div key={`${framework.framework_id}-${framework.framework_version}`} className="space-y-4">
      {frameworks.length > 1 && <p className="text-xs font-semibold text-slate-500">{framework.framework_name || framework.framework_code || framework.framework_id} · v{framework.framework_version}</p>}
      {(framework.domain_competencies || []).map((domain) => {
        const level = domain.level;
        const assessed = level !== null && level !== undefined;
        const maxLevel = domain.estimate?.milestone_probabilities?.length || 5;
        return <div key={domain.domain_code} className="space-y-1.5">
          <div className="flex items-center justify-between gap-3 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-bold text-slate-800"><span className={`h-2 w-2 rounded-full shrink-0 ${assessed ? 'bg-blue-600' : 'bg-slate-400'}`} /><span>{domain.domain_name ? `${domain.domain_code} \u2014 ${domain.domain_name}` : domain.domain_code}</span></div>
            <span className="font-bold text-slate-900 text-sm sm:text-base shrink-0">{assessed ? `Level ${level}` : 'Chưa xác định'}</span>
          </div>
          <div className="h-2 w-full bg-slate-100 overflow-hidden" role="meter" aria-label={`Level ${domain.domain_code}`} aria-valuemin={0} aria-valuemax={maxLevel} aria-valuenow={assessed ? level : undefined} aria-valuetext={assessed ? `Level ${level}` : 'Chưa xác định'}>
            <div className="h-full bg-blue-600" style={{ width: `${assessed ? Math.min(100, Math.max(0, level / maxLevel * 100)) : 0}%` }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-xs text-slate-500"><span>{statusLabels[domain.estimate?.status || ''] || (assessed ? 'Đã xác định level' : 'Chưa xác định level')}</span>{domain.estimate?.evidence_count !== undefined && <span>{domain.estimate.evidence_count} bằng chứng đánh giá</span>}</div>
        </div>;
      })}
    </div>)}
  </div>;
}
