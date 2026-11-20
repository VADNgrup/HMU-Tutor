"use client";

import { useState } from "react";
import { LearningProfileResponse } from "@/features/dashboard/types/dashboard.types";
import { Spinner } from "@/components/common/Spinner";
import {
  Layers,
  BookOpen,
  Stethoscope,
  Users,
  ShieldCheck,
  TrendingUp,
  Award,
  Activity,
} from "lucide-react";

const getDomainMeta = (code: string) => {
  const c = (code || "").toUpperCase();
  if (c.includes("MK")) {
    return {
      Icon: BookOpen,
      bg: "bg-blue-50",
      text: "text-blue-700",
      border: "border-blue-200",
      bar: "bg-[#0A3268]",
      label: "Kiến thức",
    };
  }
  if (c.includes("PC")) {
    return {
      Icon: Stethoscope,
      bg: "bg-teal-50",
      text: "text-teal-700",
      border: "border-teal-200",
      bar: "bg-teal-600",
      label: "Lâm sàng",
    };
  }
  if (c.includes("ICS")) {
    return {
      Icon: Users,
      bg: "bg-indigo-50",
      text: "text-indigo-700",
      border: "border-indigo-200",
      bar: "bg-indigo-600",
      label: "Giao tiếp",
    };
  }
  if (c.includes("SBP")) {
    return {
      Icon: ShieldCheck,
      bg: "bg-purple-50",
      text: "text-purple-700",
      border: "border-purple-200",
      bar: "bg-purple-600",
      label: "Hệ thống y tế",
    };
  }
  if (c.includes("PBLI")) {
    return {
      Icon: TrendingUp,
      bg: "bg-amber-50",
      text: "text-amber-800",
      border: "border-amber-200",
      bar: "bg-amber-600",
      label: "Cải tiến",
    };
  }
  return {
    Icon: Award,
    bg: "bg-rose-50",
    text: "text-rose-700",
    border: "border-rose-200",
    bar: "bg-rose-600",
    label: "Chuyên nghiệp",
  };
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
    <div className={`p-5 sm:p-6 rounded-none space-y-5 ${borderless ? "bg-white" : "border border-slate-200 bg-white shadow-none"}`}>
      {!borderless && (
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-[#0A3268]" />
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Ma trận năng lực hiện tại
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-slate-500">
              Các miền năng lực cốt lõi và mức độ thành thạo tích lũy từ kết quả khảo thí
            </p>
          </div>
          {profile?.updated_at && (
            <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 border border-slate-200">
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
            className={`px-3 py-1.5 text-xs font-bold rounded-none border transition-colors cursor-pointer ${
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
                className={`px-3 py-1.5 text-xs font-bold rounded-none border transition-colors cursor-pointer ${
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
        <div className="py-12 flex justify-center">
          <Spinner text="Đang tải hồ sơ năng lực..." />
        </div>
      ) : error ? (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      ) : !frameworks.some((framework) => framework.domain_competencies?.length) ? (
        <div className="py-12 text-center text-sm text-slate-500">
          Chưa có dữ liệu miền năng lực nào được thiết lập.
        </div>
      ) : (
        <div className="space-y-6">
          {displayedFrameworks.map((framework) => (
            <div
              key={`${framework.framework_id}-${framework.framework_version}`}
              className="space-y-4 pb-4 border-b border-slate-100 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center justify-between bg-slate-50/70 px-4 py-2.5 border border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 bg-[#0A3268]" />
                  <p className="text-xs sm:text-sm font-bold text-slate-800 uppercase tracking-wide">
                    {framework.framework_name || framework.framework_code || framework.framework_id} • Phiên bản v{framework.framework_version}
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {framework.domain_competencies?.length || 0} miền năng lực
                </span>
              </div>

              <div className={compact ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" : "grid grid-cols-1 lg:grid-cols-2 gap-4"}>
                {(framework.domain_competencies || []).map((domain) => {
                  const level = domain.level;
                  const assessed = level !== null && level !== undefined;
                  const currentLevel = assessed ? Math.max(1, Math.min(5, Number(level))) : 0;
                  const meta = getDomainMeta(domain.domain_code);
                  const DomainIcon = meta.Icon;

                  return (
                    <div
                      key={domain.domain_code}
                      className="p-4 sm:p-5 bg-white border border-slate-200 hover:border-[#0A3268] hover:shadow-xs transition-all space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-8 h-8 border ${meta.border} ${meta.bg} flex items-center justify-center shrink-0`}>
                              <DomainIcon className={`w-4 h-4 ${meta.text}`} />
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className={`text-xs font-bold font-mono px-2 py-0.5 border ${meta.border} ${meta.bg} ${meta.text} shrink-0`}>
                                {domain.domain_code}
                              </span>
                              <span className="text-xs text-slate-500 font-medium truncate">
                                {meta.label}
                              </span>
                            </div>
                          </div>

                          <div className="shrink-0">
                            {assessed ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 text-xs font-extrabold bg-blue-50 text-blue-800 border border-blue-200 font-mono">
                                Level {currentLevel} / 5
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 text-xs font-medium bg-slate-50 text-slate-500 border border-slate-200">
                                Chưa đánh giá
                              </span>
                            )}
                          </div>
                        </div>

                        <h4
                          className="text-base font-bold text-slate-900 leading-snug line-clamp-2 min-h-[44px]"
                          title={domain.domain_name || domain.domain_code}
                        >
                          {domain.domain_name || domain.domain_code}
                        </h4>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500 font-medium">Bậc năng lực tích lũy</span>
                          <span className="font-mono font-bold text-slate-800">
                            {assessed ? `Mức ${currentLevel}/5` : "0/5"}
                          </span>
                        </div>

                        <div className="grid grid-cols-5 gap-1.5 h-2 w-full">
                          {[1, 2, 3, 4, 5].map((step) => {
                            const isFilled = assessed && currentLevel >= step;
                            return (
                              <div
                                key={step}
                                className={`h-full transition-all ${
                                  isFilled
                                    ? meta.bar
                                    : "bg-slate-100 border border-slate-200/60"
                                }`}
                                title={`Mức ${step}`}
                              />
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium pt-0.5">
                          <span>Mức 1</span>
                          <span className="text-slate-600 font-semibold">Chuẩn tốt nghiệp (Mức 3)</span>
                          <span>Mức 5</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span>
                          {domain.competencies?.length ? `${domain.competencies.length} năng lực nhánh` : "Khung chuẩn nội trú"}
                        </span>
                        <span className={assessed ? "text-emerald-700 font-medium" : "text-slate-400"}>
                          {assessed
                            ? domain.estimate?.evidence_count
                              ? `${domain.estimate.evidence_count} bằng chứng`
                              : "Đã hiệu chuẩn"
                            : "Chờ làm bài thi"}
                        </span>
                      </div>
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
