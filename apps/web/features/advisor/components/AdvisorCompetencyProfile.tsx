"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { LearningProfileResponse } from "@/features/dashboard/types/dashboard.types";
import { Spinner } from "@/components/common/Spinner";
import { useAuth } from "@/context/AuthContext";
import { fetchTheoryTests, fetchMyTheorySessions, startTheorySession } from "@/features/assessment/services/assessment.api";
import { TheoryTestItem } from "@/features/assessment/types/assessment.types";
import { toast } from "sonner";
import {
  Layers,
  BookOpen,
  Stethoscope,
  Users,
  ShieldCheck,
  TrendingUp,
  Award,
  Activity,
  ClipboardCheck,
  ArrowRight,
  Loader2,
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
  const router = useRouter();
  const { user } = useAuth();
  const frameworks = Array.isArray(profile?.framework_progress) ? profile.framework_progress : [];
  const [activeTab, setActiveTab] = useState<string>("ALL");
  const [entranceTests, setEntranceTests] = useState<TheoryTestItem[]>([]);
  const [hasSubmittedTest, setHasSubmittedTest] = useState(false);
  const [startingTestId, setStartingTestId] = useState<string | null>(null);

  const hasAnyAssessed = useMemo(() => {
    if (hasSubmittedTest) return true;
    return frameworks.some((fw) =>
      (fw.domain_competencies || []).some((dom) =>
        (dom.competencies || []).some(
          (comp) =>
            (comp.level !== null && comp.level !== undefined) ||
            (Array.isArray((comp as any).topic_progress) &&
              (comp as any).topic_progress.some((tp: any) => tp.level !== null && tp.level !== undefined))
        )
      )
    );
  }, [frameworks, hasSubmittedTest]);

  const specialtyCode = (profile?.specialty_code || user?.specialty_code || "").toUpperCase();

  useEffect(() => {
    if (loading || !user?.id) return;
    let cancelled = false;
    Promise.all([
      fetchTheoryTests(50).catch(() => null),
      fetchMyTheorySessions().catch(() => null),
    ]).then(([testsRes, sessionsRes]) => {
      if (cancelled) return;
      const sessions = Array.isArray(sessionsRes) ? sessionsRes : sessionsRes?.items || [];
      const submitted = sessions.some((s: any) => String(s?.status || "").toUpperCase() === "SUBMITTED");
      if (submitted) {
        setHasSubmittedTest(true);
        return;
      }
      const all = testsRes?.items || [];
      const entrance = all.filter((t) =>
        (t.code || "").toUpperCase().includes("ENTRANCE-TEST")
      );
      if (specialtyCode) {
        const matched = entrance.filter((t) =>
          (t.code || "").toUpperCase().startsWith(`${specialtyCode}-`)
        );
        setEntranceTests(matched.length > 0 ? matched : entrance);
      } else {
        setEntranceTests(entrance);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loading, specialtyCode, user?.id]);

  const handleStartEntranceTest = async (testId: string) => {
    if (startingTestId) return;
    try {
      setStartingTestId(testId);
      const session = await startTheorySession(testId);
      router.push(`/danh-gia/${session.id}`);
    } catch (err) {
      toast.error("Không thể khởi tạo bài đánh giá đầu vào", {
        description: err instanceof Error ? err.message : "Vui lòng thử lại sau.",
      });
      setStartingTestId(null);
    }
  };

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

      {!loading && !hasAnyAssessed && entranceTests.length > 0 && (
        <div className="bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="bg-gradient-to-r from-[#0A3268] via-[#124182] to-[#1D5BB0] px-6 py-5 text-white">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-6 h-6 text-white" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-100">
                  <span>Khởi tạo hồ sơ năng lực</span>
                </div>
                <h4 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  Đánh giá năng lực đầu vào
                </h4>
                <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed max-w-2xl">
                  Hoàn thành bài kiểm tra nhanh đầu vào để hệ thống đo lường mức năng lực ban đầu, phát hiện lỗ hổng kiến thức và tự động thiết kế lộ trình học tập dành riêng cho bạn.
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            <div className="space-y-3">
              {entranceTests.map((test) => (
                <div
                  key={test.id}
                  className="bg-slate-50/70 hover:bg-blue-50/40 border border-slate-200 hover:border-blue-300 transition-all p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#0A3268] bg-blue-50 border border-blue-200 px-2 py-0.5">
                        {test.code}
                      </span>
                      {test.questions_count > 0 && (
                        <span className="text-[11px] font-medium text-slate-500">
                          {test.questions_count} câu hỏi
                        </span>
                      )}
                      {test.time_limit_seconds ? (
                        <span className="text-[11px] font-medium text-slate-500">
                          • {Math.round(test.time_limit_seconds / 60)} phút
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                      {test.title}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={startingTestId === test.id}
                    onClick={() => handleStartEntranceTest(test.id)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0A3268] hover:bg-[#104382] text-white text-xs sm:text-sm font-bold transition-all shadow-xs cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {startingTestId === test.id ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang khởi tạo...</span>
                      </>
                    ) : (
                      <>
                        <span>Làm bài ngay</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
              <div className="flex items-start gap-2.5 p-2.5 bg-slate-50/60 border border-slate-100">
                <Activity className="w-4 h-4 text-[#0A3268] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800">Đo mức năng lực nền</p>
                  <p className="text-slate-500 mt-0.5">Xác định điểm xuất phát trên ma trận năng lực.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-2.5 bg-slate-50/60 border border-slate-100">
                <TrendingUp className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800">Phát hiện lỗ hổng</p>
                  <p className="text-slate-500 mt-0.5">Chỉ rõ các chuyên đề cần ưu tiên củng cố.</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-2.5 bg-slate-50/60 border border-slate-100">
                <BookOpen className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-800">Lộ trình cá nhân hóa</p>
                  <p className="text-slate-500 mt-0.5">Tự động đề xuất bài giảng và ca lâm sàng phù hợp.</p>
                </div>
              </div>
            </div>
          </div>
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
        entranceTests.length > 0 ? null : (
          <div className="py-12 text-center text-sm text-slate-500">
            Chưa có dữ liệu miền năng lực nào được thiết lập.
          </div>
        )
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
                      className="p-4 sm:p-5 bg-white border border-slate-200 hover:border-[#0A3268] hover:shadow-xs transition-all space-y-4"
                    >
                      {/* Hàng 1: Thông tin năng lực & Badge trạng thái */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-9 h-9 border ${meta.border} ${meta.bg} flex items-center justify-center shrink-0 rounded-xs`}>
                            <DomainIcon className={`w-4 h-4 ${meta.text}`} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-slate-500 font-semibold">
                                {meta.label}
                              </span>
                              <span className="text-xs text-slate-400">
                                • {domain.competencies?.length ? `${domain.competencies.length} năng lực nhánh` : "Chuẩn nội trú"}
                              </span>
                            </div>
                            <h4
                              className="text-sm sm:text-base font-bold text-slate-900 leading-snug truncate"
                              title={domain.domain_name || domain.domain_code}
                            >
                              {domain.domain_name || domain.domain_code}
                            </h4>
                          </div>
                        </div>

                        {/* Badge trạng thái bên phải */}
                        <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                          {assessed ? (
                            <>
                              <span className="text-xs text-emerald-700 font-medium">
                                {domain.estimate?.evidence_count
                                  ? `${domain.estimate.evidence_count} bằng chứng`
                                  : "Đã hiệu chuẩn"}
                              </span>
                              <span className="inline-flex items-center px-2.5 py-1 text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 font-mono rounded-xs">
                                Mức {currentLevel} / 5
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-xs text-slate-400 font-normal">
                                Chờ làm bài thi
                              </span>
                              <span className="inline-flex items-center px-2.5 py-1 text-xs font-medium bg-slate-50 text-slate-600 border border-slate-200 rounded-xs">
                                Chưa đánh giá
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Hàng 2: Thanh tiến trình 5 bậc */}
                      <div className="space-y-1.5 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-600 font-medium">Bậc tích lũy</span>
                          <span className="font-mono font-bold text-slate-900">
                            {assessed ? `Mức ${currentLevel}/5` : "0/5"}
                          </span>
                        </div>

                        <div className="grid grid-cols-5 gap-1.5 h-2 w-full">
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

                        <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium">
                          <span>Mức 1</span>
                          <span className="text-slate-700 font-semibold text-center truncate px-1">
                            Chuẩn tốt nghiệp (Mức 3)
                          </span>
                          <span>Mức 5</span>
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
