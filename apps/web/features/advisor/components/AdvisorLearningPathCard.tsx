"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Compass,
  Loader2,
  BookOpen,
  HelpCircle,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  FileText,
  Activity,
  Layers,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Spinner } from "@/components/common/Spinner";
import { startTheorySession } from "@/features/assessment/services/assessment.api";
import { createClinicalAssessmentSession } from "@/features/minicex/services/mini-cex.api";
import { formatAssessmentError } from "@/features/assessment/utils/assessment-error";
import { toast } from "sonner";
import { LearningPathActivity, LearningPathStepResponse } from "../types/advisor.types";
import { InteractiveLectureView } from "./InteractiveLectureView";

export function AdvisorLearningPathCard({
  steps,
  loading,
  error,
  borderless = false,
}: {
  steps: LearningPathStepResponse[];
  loading: boolean;
  error: string;
  borderless?: boolean;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startError, setStartError] = useState("");
  const [activeLecture, setActiveLecture] = useState<{
    topicCode: string;
    topicName: string;
    weakReason?: string;
  } | null>(null);

  const sorted = [...steps].sort((a, b) => a.step_order - b.step_order);
  const primaryStep = sorted[0];

  const startActivity = async (activity: LearningPathActivity) => {
    if (!user || startingId) return;
    setStartingId(`${activity.type}-${activity.id}`);
    setStartError("");
    try {
      if (activity.type === "theory_test") {
        const session = await startTheorySession(activity.id);
        router.push(`/danh-gia/${session.id}`);
      } else {
        const session = await createClinicalAssessmentSession({
          assessment_type: activity.type === "mini_cex" ? "MINI_CEX" : "CBD",
          assessment_mode: "AI_SIMULATION",
          learner_id: user.id,
          ...(activity.type === "mini_cex"
            ? { case_minicex_config_id: activity.id }
            : { case_cbd_config_id: activity.id }),
        });
        router.push(`/danh-gia/minicex/${session.id}`);
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Không bắt đầu được hoạt động học tập.";
      const isStaff = user?.role === "TEACHER" || user?.role === "SYSTEM_ADMIN";
      const info = formatAssessmentError(raw, isStaff);
      setStartError(info.description);
      toast.error(info.title, { description: info.description, duration: 7000 });
    } finally {
      setStartingId(null);
    }
  };

  if (loading) {
    return (
      <div className={`p-6 ${borderless ? "bg-white" : "border border-slate-200 bg-white"}`}>
        <Spinner text="Đang tải lộ trình học..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className={`p-6 ${borderless ? "bg-white" : "border border-slate-200 bg-white"}`}>
        <p role="alert" className="text-sm text-red-600">{error}</p>
      </div>
    );
  }

  if (!sorted.length) {
    return (
      <div className={`p-8 text-center ${borderless ? "bg-white" : "border border-slate-200 bg-white"}`}>
        <Compass className="w-10 h-10 text-slate-300 mx-auto mb-2" />
        <p className="text-sm text-slate-500">Chưa có lộ trình học tập đề xuất.</p>
      </div>
    );
  }

  const content = primaryStep?.content;
  const whyReason = content?.why_reason || content?.description || primaryStep?.reason;
  const nextStep = content?.next_step;

  const lecture = content?.weak_topic;
  const readings = content?.reading_materials || [];
  const theoryTests = content?.theory_tests || [];
  const assessments = content?.assessments || [];
  const allPractice = [...theoryTests, ...assessments];

  // Nếu đang mở bài giảng thì hiển thị InteractiveLectureView full tab
  if (activeLecture) {
    return (
      <div className="w-full h-full min-h-[600px] flex flex-col bg-white">
        <InteractiveLectureView
          onClose={() => setActiveLecture(null)}
          topicCode={activeLecture.topicCode}
          topicName={activeLecture.topicName}
          weakReason={activeLecture.weakReason}
        />
      </div>
    );
  }

  return (
    <div className={`p-4 sm:p-6 space-y-6 ${borderless ? "bg-white" : "border border-slate-200 bg-white shadow-xs"}`}>
      {startError && <p role="alert" className="text-sm text-red-600">{startError}</p>}

      {/* Header tiêu đề */}
      <div className="space-y-2 border-b border-slate-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 break-words">
              {content?.title || `Lộ trình cải thiện: ${lecture?.topic_name || "Chuyên đề Y khoa"}`}
            </h3>
            {content?.weak_competency && (
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600">
                <span>Trọng tâm năng lực:</span>
                <span className="font-bold text-[#0A3268] break-words">
                  {content.weak_competency.competency_name || content.weak_competency.competency_code}
                </span>
                {content.weak_competency.level !== null && (
                  <span className="px-2 py-0.5 bg-blue-50 text-blue-700 font-semibold border border-blue-200 text-xs rounded-xs">
                    Mức {content.weak_competency.level}/5
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {whyReason && (
          <div className="p-3.5 bg-amber-50/70 border border-amber-200 space-y-1 text-xs sm:text-sm text-amber-950/85 rounded-none">
            <div className="flex items-center gap-2 text-amber-900 font-bold">
              <HelpCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Tại sao cần thực hiện lộ trình này?</span>
            </div>
            <p className="leading-relaxed break-words">{whyReason}</p>
          </div>
        )}
      </div>

      {/* 3 STEPS CHUẨN SƯ PHẠM LÂM SÀNG - Tràn rộng chiều ngang kèm đường nối liên hoàn */}
      <div className="w-full py-2 pl-9 sm:pl-10 pr-1 sm:pr-2 space-y-6 sm:space-y-8 relative">
        {/* ================= STEP 1: BÀI GIẢNG TƯƠNG TÁC ================= */}
        <div className="relative">
          {/* Đoạn nối từ Bước 1 xuống Bước 2 */}
          <div className="absolute -left-0.5 sm:left-0 top-16 bottom-[-32px] w-0.5 bg-slate-300 z-0" />

          {/* Khối kim cương Step 1 */}
          <div className="absolute -left-7 sm:-left-8 top-5 w-14 h-14 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center transform rotate-45 bg-gradient-to-br from-[#FACC15] via-[#EAB308] to-[#CA8A04] shadow-md border-2 border-white z-10">
            <div className="transform -rotate-45 text-center leading-none select-none">
              <span className="block text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-950">
                Bước
              </span>
              <span className="block text-lg sm:text-xl font-black text-slate-900 mt-0.5">
                1
              </span>
            </div>
          </div>

          {/* Hộp nội dung Step 1 */}
          <div className="ml-5 sm:ml-6 pl-8 sm:pl-10 pr-4 sm:pr-5 py-4 rounded-2xl border border-amber-200/90 bg-white shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-amber-100 pb-2">
              <span className="text-xs font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-amber-600" />
                1. Bài giảng tương tác cốt lõi
              </span>
              <span className="text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/60">
                Lý thuyết & Thuyết minh
              </span>
            </div>

            {lecture ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50/30 p-3 rounded-xl border border-amber-200/60">
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="text-sm sm:text-base font-bold text-slate-900 break-words leading-snug">
                    {lecture.topic_name || lecture.topic_code}
                  </p>
                  <p className="text-xs text-slate-500 break-words leading-relaxed">
                    Slide trình chiếu sinh động có thuyết minh và các câu hỏi kiểm tra nhanh theo tình huống.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setActiveLecture({
                      topicCode: lecture.topic_code,
                      topicName: lecture.topic_name || lecture.topic_code,
                      weakReason: whyReason || undefined,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0A3268] hover:bg-[#082852] text-white text-xs font-medium rounded-full cursor-pointer shadow-2xs transition-colors shrink-0 whitespace-nowrap"
                >
                  Vào học bài giảng <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic py-1">Chưa có bài giảng tương tác cho nội dung này.</p>
            )}
          </div>
        </div>

        {/* ================= STEP 2: TÀI LIỆU CẦN ĐỌC & NGHIÊN CỨU ================= */}
        <div className="relative">
          {/* Đoạn nối từ Bước 2 xuống Bước 3 */}
          <div className="absolute -left-0.5 sm:left-0 top-16 bottom-[-32px] w-0.5 bg-slate-300 z-0" />

          {/* Khối kim cương Step 2 */}
          <div className="absolute -left-7 sm:-left-8 top-5 w-14 h-14 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center transform rotate-45 bg-gradient-to-br from-[#F97316] via-[#EA580C] to-[#C2410C] shadow-md border-2 border-white z-10">
            <div className="transform -rotate-45 text-center leading-none select-none">
              <span className="block text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-orange-100">
                Bước
              </span>
              <span className="block text-lg sm:text-xl font-black text-white mt-0.5">
                2
              </span>
            </div>
          </div>

          {/* Hộp nội dung Step 2 */}
          <div className="ml-5 sm:ml-6 pl-8 sm:pl-10 pr-4 sm:pr-5 py-4 rounded-2xl border border-orange-200/90 bg-white shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-orange-100 pb-2">
              <span className="text-xs font-bold text-orange-800 uppercase tracking-wider flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-orange-600" />
                2. Tài liệu cần đọc & nghiên cứu
              </span>
              <span className="text-[11px] font-medium text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full border border-orange-200/60">
                {readings.length} Tài liệu
              </span>
            </div>

            {readings.length > 0 ? (
              <div className="space-y-2.5">
                {readings.map((doc, idx) => (
                  <div
                    key={doc.id || idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-orange-50/30 rounded-xl border border-orange-200/60"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 break-words leading-snug">
                        {doc.title}
                      </p>
                      <p className="text-[11px] text-slate-500 break-words">
                        {doc.category || "Học liệu"} · {doc.publisher || "Kho tri thức ĐH Y Hà Nội"}
                      </p>
                    </div>
                    <a
                      href={`/tai-lieu?q=${encodeURIComponent(doc.title)}`}
                      className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 bg-white border border-slate-300 hover:border-[#0A3268] text-slate-700 hover:text-[#0A3268] text-xs font-medium rounded-full cursor-pointer shadow-2xs transition-colors shrink-0 whitespace-nowrap"
                    >
                      Đọc ngay <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic py-1">Không có tài liệu bổ trợ nào.</p>
            )}
          </div>
        </div>

        {/* ================= STEP 3: ĐÁNH GIÁ & CA BỆNH THỰC HÀNH ================= */}
        <div className="relative">
          {/* Khối kim cương Step 3 */}
          <div className="absolute -left-7 sm:-left-8 top-5 w-14 h-14 sm:w-16 sm:h-16 rounded-xl flex items-center justify-center transform rotate-45 bg-gradient-to-br from-[#0A3268] via-[#082852] to-[#051a36] shadow-md border-2 border-white z-10">
            <div className="transform -rotate-45 text-center leading-none select-none">
              <span className="block text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-blue-200">
                Bước
              </span>
              <span className="block text-lg sm:text-xl font-black text-white mt-0.5">
                3
              </span>
            </div>
          </div>

          {/* Hộp nội dung Step 3 */}
          <div className="ml-5 sm:ml-6 pl-8 sm:pl-10 pr-4 sm:pr-5 py-4 rounded-2xl border border-blue-200/90 bg-white shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-blue-100 pb-2">
              <span className="text-xs font-bold text-[#0A3268] uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#0A3268]" />
                3. Đánh giá năng lực & Ca bệnh thực hành
              </span>
              <span className="text-[11px] font-medium text-[#0A3268] bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200/60">
                {allPractice.length} Bài thi & Ca bệnh
              </span>
            </div>

            {allPractice.length > 0 ? (
              <div className="space-y-2.5">
                {allPractice.map((act) => {
                  const isStarting = startingId === `${act.type}-${act.id}`;
                  return (
                    <div
                      key={`${act.type}-${act.id}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-blue-50/20 rounded-xl border border-blue-100 hover:border-blue-200 transition-colors"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {act.type === "theory_test" ? (
                            <span className="px-2 py-0.2 bg-blue-100 text-[#0A3268] text-[10px] font-bold rounded-xs uppercase">
                              Bài thi lý thuyết
                            </span>
                          ) : (
                            <span className="px-2 py-0.2 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-xs uppercase">
                              {act.type === "mini_cex" ? "Mini-CEX" : "CBD"}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400 font-mono">
                            {act.code}
                          </span>
                        </div>
                        {/* Text dài tự xuống dòng đầy đủ, không dùng truncate hay ba chấm */}
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 break-words leading-snug">
                          {act.title}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!!startingId || !user}
                        onClick={() => startActivity(act)}
                        className="inline-flex items-center justify-center gap-1 px-4 py-2 bg-[#0A3268] hover:bg-[#082852] text-white text-xs font-medium rounded-full cursor-pointer shadow-2xs transition-colors shrink-0 whitespace-nowrap disabled:opacity-40"
                      >
                        {isStarting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <>
                            Bắt đầu <ArrowUpRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic py-1">Chưa có bài thi hoặc ca bệnh nào.</p>
            )}
          </div>
        </div>
      </div>

      {/* Footer hướng dẫn tiếp theo */}
      {nextStep && (
        <div className="p-3.5 bg-slate-50 border border-slate-200 text-xs flex items-start gap-2.5 text-slate-700">
          <ArrowRight className="w-4 h-4 text-[#0A3268] shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0 flex-1">
            <span className="font-semibold text-[#0A3268] text-xs uppercase tracking-wider block">
              Sau khi hoàn thành các bước trên:
            </span>
            <p className="text-xs leading-relaxed text-slate-600 break-words">{nextStep}</p>
          </div>
        </div>
      )}
    </div>
  );
}
