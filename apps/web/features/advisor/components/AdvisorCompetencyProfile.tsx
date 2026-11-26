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
              <div className="flex flex-col space-y-3">
                {(framework.domain_competencies || []).map((domain) => {
                  const level = domain.level;
                  const assessed = level !== null && level !== undefined;
                  const currentLevel = assessed ? Math.max(1, Math.min(5, Number(level))) : 0;
                  const meta = getDomainMeta(domain.domain_code);
                  const DomainIcon = meta.Icon;

                  return (
                    <div
                      key={domain.domain_code}
                      className="p-4 sm:p-5 bg-white border border-slate-200 hover:border-[#0A3268] hover:shadow-xs transition-all flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                    >
                      <div className="flex items-start sm:items-center gap-3.5 xl:w-5/12 min-w-0">
                        <div className={`w-10 h-10 border ${meta.border} ${meta.bg} flex items-center justify-center shrink-0 rounded-xs mt-0.5 sm:mt-0`}>
                          <DomainIcon className={`w-5 h-5 ${meta.text}`} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className={`text-xs font-bold font-mono px-2 py-0.5 border ${meta.border} ${meta.bg} ${meta.text} shrink-0`}>
                              {domain.domain_code}
                            </span>
                            <span className="text-xs sm:text-sm text-slate-700 font-semibold whitespace-nowrap">
                              {meta.label}
                            </span>
                            <span className="text-xs text-slate-400 whitespace-nowrap">
                              • {domain.competencies?.length ? `${domain.competencies.length} năng lực nhánh` : "Chuẩn nội trú"}
                            </span>
                          </div>
                          <h4
                            className="text-base font-bold text-slate-900 leading-snug line-clamp-2 sm:line-clamp-1"
                            title={domain.domain_name || domain.domain_code}
                          >
                            {domain.domain_name || domain.domain_code}
                          </h4>
                        </div>
                      </div>

                      <div className="xl:w-4/12 flex flex-col justify-center space-y-2 border-t xl:border-t-0 pt-3 xl:pt-0 border-slate-100">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-600 font-semibold">Bậc tích lũy</span>
                          <span className="font-mono font-bold text-slate-900 text-sm">
                            {assessed ? `Mức ${currentLevel}/5` : "0/5"}
                          </span>
                        </div>

                        <div className="grid grid-cols-5 gap-1.5 h-2.5 w-full">
                          {[1, 2, 3, 4, 5].map((step) => {
                            const isFilled = assessed && currentLevel >= step;
                            return (
                              <div
                                key={step}
                                className={`h-full transition-all rounded-xs ${
                                  isFilled
                                    ? meta.bar
                                    : "bg-slate-100 border border-slate-200/60"
                                }`}
                                title={`Mức ${step}`}
                              />
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
                          <span>Mức 1</span>
                          <span className="text-slate-700 font-semibold">Chuẩn tốt nghiệp (Mức 3)</span>
                          <span>Mức 5</span>
                        </div>
                      </div>

                      <div className="xl:w-3/12 flex items-center justify-between xl:justify-end gap-3.5 shrink-0 border-t xl:border-t-0 pt-2.5 xl:pt-0 border-slate-100">
                        <span className={`text-sm ${assessed ? "text-emerald-700 font-medium" : "text-slate-500"} whitespace-nowrap`}>
                          {assessed
                            ? domain.estimate?.evidence_count
                              ? `${domain.estimate.evidence_count} bằng chứng`
                              : "Đã hiệu chuẩn"
                            : "Chờ làm bài thi"}
                        </span>

                        <div className="shrink-0">
                          {assessed ? (
                            <span className="inline-flex items-center px-3 py-1.5 text-xs font-extrabold bg-blue-50 text-blue-800 border border-blue-200 font-mono rounded-xs whitespace-nowrap">
                              Level {currentLevel} / 5
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-3 py-1.5 text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200 rounded-xs whitespace-nowrap">
                              Chưa đánh giá
                            </span>
                          )}
                        </div>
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
