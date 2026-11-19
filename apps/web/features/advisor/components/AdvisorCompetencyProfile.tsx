"use client";

import { useState } from "react";
import { LearningProfileResponse } from "@/features/dashboard/types/dashboard.types";
import { Spinner } from "@/components/common/Spinner";
import { Layers } from "lucide-react";

const statusLabels: Record<string, string> = {
  uncalibrated: "Chưa có cấu hình đánh giá",
  insufficient_evidence: "Chưa đủ dữ liệu đánh giá",
  insufficient_precision: "Chưa đủ độ tin cậy để xác định level",
  below_first_milestone: "Chưa đạt mức 1",
  estimated: "Đã ước lượng năng lực",
};

export function AdvisorCompetencyProfile({
  profile,
  loading,
  error,
  borderless = false,
  compact = false,
}: {
  profile: LearningProfileResponse | null;
  loading: boolean;
  error: string;
  borderless?: boolean;
  compact?: boolean;
}) {
  const frameworks = Array.isArray(profile?.framework_progress) ? profile.framework_progress : [];
  const [activeTab, setActiveTab] = useState<string>("ALL");

  const displayedFrameworks =
    activeTab === "ALL"
      ? frameworks
      : frameworks.filter(
          (f) => `${f.framework_id}-${f.framework_version}` === activeTab
        );

  return (
    <div className={`p-5 rounded-none space-y-4 ${borderless ? "bg-white" : "border border-slate-200 bg-white shadow-none"}`}>
      {!borderless && (
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Layers className="h-4.5 w-4.5 text-[#0A3268]" />
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Ma trận năng lực hiện tại
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-500">
              Các miền năng lực và level từ hồ sơ học tập của bạn
            </p>
          </div>
          {profile?.updated_at && (
            <span className="text-[11px] font-medium text-slate-600 bg-slate-100 px-2.5 py-1 border border-slate-200">
              Cập nhật: {new Date(profile.updated_at).toLocaleDateString("vi-VN")}
            </span>
          )}
        </div>
      )}

      {frameworks.length > 1 && (
        <div className="flex flex-wrap gap-1.5 pb-1">
          <button
            type="button"
            onClick={() => setActiveTab("ALL")}
            className={`px-2.5 py-1 text-xs font-semibold rounded-none border transition-colors cursor-pointer ${
              activeTab === "ALL"
                ? "bg-[#0A3268] text-white border-[#0A3268]"
                : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
            }`}
          >
            Tất cả ({frameworks.length})
          </button>
          {frameworks.map((fw) => {
            const key = `${fw.framework_id}-${fw.framework_version}`;
            const isSelected = activeTab === key;
            const name = fw.framework_name || fw.framework_code || fw.framework_id;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                title={name}
                className={`px-3 py-1 text-xs font-semibold rounded-none border transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[#0A3268] text-white border-[#0A3268]"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <Spinner text="Đang tải hồ sơ năng lực..." />
      ) : error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : !frameworks.some((framework) => framework.domain_competencies?.length) ? (
        <p className="py-6 text-sm text-slate-500 text-center">
          Chưa có dữ liệu miền năng lực.
        </p>
      ) : (
        <div className="space-y-4">
          {displayedFrameworks.map((framework) => (
            <div
              key={`${framework.framework_id}-${framework.framework_version}`}
              className="space-y-3 pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                  {framework.framework_name || framework.framework_code || framework.framework_id} · v{framework.framework_version}
                </p>
                <span className="text-[11px] text-slate-400 font-medium">
                  {framework.domain_competencies?.length || 0} miền năng lực
                </span>
              </div>

              <div className={compact ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3" : "space-y-3"}>
              {(framework.domain_competencies || []).map((domain) => {
                const level = domain.level;
                const assessed = level !== null && level !== undefined;
                const maxLevel = domain.estimate?.milestone_probabilities?.length || 5;

                return (
                  <div key={domain.domain_code} className={`space-y-1.5 bg-slate-50/50 border border-slate-100 ${compact ? "p-4" : "p-2.5"}`}>
                    <div className={`flex gap-3 text-xs sm:text-sm ${compact ? "h-full flex-col justify-between" : "items-center justify-between"}`}>
                      <div className="flex items-center gap-2 font-bold text-slate-800">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            assessed ? "bg-blue-600" : "bg-slate-400"
                          }`}
                        />
                        <span>
                          {domain.domain_name
                            ? `${domain.domain_code} — ${domain.domain_name}`
                            : domain.domain_code}
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 text-sm shrink-0">
                        {assessed ? `Level ${level}` : "Chưa xác định"}
                      </span>
                    </div>

                    {!compact && <><div
                      className="h-2 w-full bg-slate-200/80 overflow-hidden"
                      role="meter"
                      aria-label={`Level ${domain.domain_code}`}
                      aria-valuemin={0}
                      aria-valuemax={maxLevel}
                      aria-valuenow={assessed ? level : undefined}
                      aria-valuetext={assessed ? `Level ${level}` : "Chưa xác định"}
                    >
                      <div
                        className="h-full bg-blue-600 transition-all duration-300"
                        style={{
                          width: `${
                            assessed
                              ? Math.min(100, Math.max(0, (level / maxLevel) * 100))
                              : 0
                          }%`,
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                      <span>
                        {statusLabels[domain.estimate?.status || ""] ||
                          (assessed ? "Đã xác định level" : "Chưa xác định level")}
                      </span>
                      {domain.estimate?.evidence_count !== undefined && (
                        <span>{domain.estimate.evidence_count} bằng chứng đánh giá</span>
                      )}
                    </div></>}
                  </div>
                );
              })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
