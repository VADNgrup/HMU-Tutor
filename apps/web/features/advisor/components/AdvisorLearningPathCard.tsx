"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Compass, Loader2, BookOpen, HelpCircle, ArrowRight, CheckCircle2, GraduationCap } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Spinner } from "@/components/common/Spinner";
import { startTheorySession } from "@/features/assessment/services/assessment.api";
import { createClinicalAssessmentSession } from "@/features/minicex/services/mini-cex.api";
import { formatAssessmentError } from "@/features/assessment/utils/assessment-error";
import { toast } from "sonner";
import { LearningPathActivity, LearningPathStepResponse } from "../types/advisor.types";
import { InteractiveLectureModal } from "./InteractiveLectureModal";

export function AdvisorLearningPathCard({ steps, loading, error, borderless = false }: {
  steps: LearningPathStepResponse[]; loading: boolean; error: string; borderless?: boolean;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startError, setStartError] = useState("");
  const [activeLecture, setActiveLecture] = useState<{
    topicCode: string;
    topicName: string;
    weakReason?: string;
  } | null>(null);
  const sorted = [...steps].sort((a, b) => a.step_order - b.step_order);

  const startActivity = async (activity: LearningPathActivity) => {
    if (!user || startingId) return;
    setStartingId(`${activity.type}-${activity.id}`); setStartError("");
    try {
      if (activity.type === "theory_test") {
        const session = await startTheorySession(activity.id);
        router.push(`/danh-gia/${session.id}`);
      } else {
        const session = await createClinicalAssessmentSession({
          assessment_type: activity.type === "mini_cex" ? "MINI_CEX" : "CBD",
          assessment_mode: "AI_SIMULATION", learner_id: user.id,
          ...(activity.type === "mini_cex" ? { case_minicex_config_id: activity.id } : { case_cbd_config_id: activity.id }),
        });
        router.push(`/danh-gia/minicex/${session.id}`);
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Không bắt đầu được hoạt động học tập.";
      const isStaff = user?.role === "TEACHER" || user?.role === "SYSTEM_ADMIN";
      const info = formatAssessmentError(raw, isStaff);
      setStartError(info.description);
      toast.error(info.title, { description: info.description, duration: 7000 });
    }
    finally { setStartingId(null); }
  };

  return <div className={`p-5 rounded-none space-y-4 ${borderless ? "bg-white" : "border border-slate-200 bg-white shadow-xs"}`}>
    {!borderless ? (
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5"><Compass className="w-5 h-5 text-[#0A3268]" /><h3 className="text-base sm:text-lg font-bold text-slate-900">Lộ trình học tập đề xuất</h3></div>
        {steps.length > 2 && <button type="button" onClick={() => setShowAll(!showAll)} className="text-xs sm:text-sm text-blue-700 hover:underline font-semibold cursor-pointer">{showAll ? 'Thu gọn' : 'Xem tất cả'}</button>}
      </div>
    ) : steps.length > 2 ? (
      <div className="flex justify-end pb-1 border-b border-slate-100">
        <button type="button" onClick={() => setShowAll(!showAll)} className="text-xs text-blue-700 hover:underline font-semibold cursor-pointer">{showAll ? 'Thu gọn' : 'Xem tất cả'}</button>
      </div>
    ) : null}
    {startError && <p role="alert" className="text-sm text-red-600">{startError}</p>}
    {loading ? <Spinner text="Đang tải lộ trình học..." /> : error ? <p role="alert" className="text-sm text-red-600">{error}</p> : !steps.length ? <p className="py-6 text-sm text-slate-500 text-center">Chưa có lộ trình học tập đề xuất.</p> : <div className="divide-y divide-slate-100">
      {(showAll ? sorted : sorted.slice(0, 2)).map((step) => {
        const content = step.content;
        const activities = [...(content?.theory_tests || []), ...(content?.assessments || [])];
        const readings = content?.reading_materials || [];
        const whyReason = content?.why_reason || content?.description || step.reason;
        const nextStep = content?.next_step;

        return <div key={step.id} className="py-5 first:pt-1 last:pb-1 space-y-5">
          <div className="space-y-2 min-w-0">
            <h4 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">{content?.title || (content?.weak_topic ? `${content.weak_topic.topic_code}${content.weak_topic.topic_name ? ` — ${content.weak_topic.topic_name}` : ''}` : `Bước ${step.step_order}`)}</h4>
            {content?.weak_competency && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <span>Trọng tâm năng lực:</span>
                <span className="font-bold text-[#0A3268]">{content.weak_competency.competency_name || content.weak_competency.competency_code}</span>
                {content.weak_competency.level !== null && <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 font-semibold border border-blue-200 text-xs rounded-sm">Mức {content.weak_competency.level}/5</span>}
              </div>
            )}
          </div>

          <div className="space-y-4">
            {whyReason && (
              <div className="p-3.5 bg-amber-50/70 border border-amber-200 space-y-1.5 text-sm">
                <div className="flex items-center gap-2 text-amber-900 font-bold">
                  <HelpCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Tại sao cần hành động này?</span>
                </div>
                <p className="text-amber-950/85 leading-relaxed text-sm">{whyReason}</p>
              </div>
            )}

            {content?.weak_topic && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800 uppercase tracking-wide">
                  <GraduationCap className="w-4 h-4 text-[#0A3268]" />
                  <span>1. Bài giảng</span>
                </div>
                <div
                  onClick={() =>
                    setActiveLecture({
                      topicCode: content.weak_topic!.topic_code,
                      topicName:
                        content.weak_topic!.topic_name ||
                        content.weak_topic!.topic_code,
                      weakReason: whyReason || undefined,
                    })
                  }
                  className="p-3.5 bg-white border border-slate-200 hover:border-[#0A3268] hover:shadow-xs transition-all cursor-pointer flex items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-base font-semibold text-slate-900 truncate">
                      {content.weak_topic.topic_name || content.weak_topic.topic_code}
                    </p>
                    <p className="text-sm text-slate-500">
                      Slide trình chiếu có thuyết minh &amp; câu hỏi kiểm tra nhanh
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0A3268] text-white text-sm font-medium shrink-0 hover:bg-[#082852] transition-colors rounded-xs">
                    Vào học <ArrowRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            )}

            {readings.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800 uppercase tracking-wide">
                  <BookOpen className="w-4 h-4 text-blue-700" />
                  <span>2. Tài liệu cần đọc & nghiên cứu</span>
                </div>
                <div className="space-y-2">
                  {readings.map((doc) => (
                    <div key={doc.id} className="p-3.5 bg-white border border-slate-200 flex items-center justify-between text-sm hover:border-[#0A3268] transition-colors">
                      <div className="space-y-1 min-w-0 pr-3">
                        <p className="text-base font-semibold text-slate-900 truncate">{doc.title}</p>
                        <p className="text-sm text-slate-500">{doc.category} · {doc.publisher || "Bộ môn"}</p>
                      </div>
                      <a href={`/tai-lieu?q=${encodeURIComponent(doc.title)}`} className="text-sm text-[#0A3268] font-semibold hover:underline shrink-0 flex items-center gap-1">
                        Xem tài liệu <ArrowRight className="w-4 h-4" />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800 uppercase tracking-wide">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>3. Bài kiểm tra & Ca bệnh thực hành</span>
              </div>
              {!activities.length ? (
                <p className="text-sm text-slate-500">Chưa có bài thi hoặc ca bệnh phù hợp cho bước này.</p>
              ) : (
                <div className="space-y-2">
                  {activities.map((activity) => (
                    <div key={`${activity.type}-${activity.id}`} className="bg-white border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-slate-300 transition-colors">
                      <div className="space-y-1 min-w-0">
                        <p className="text-base font-semibold text-slate-900 break-words">{activity.title}</p>
                        <p className="text-sm text-slate-500">{activity.type === 'theory_test' ? 'Lý thuyết' : activity.type === 'mini_cex' ? 'Mini-CEX' : 'CBD'} · {activity.code} · v{activity.version}</p>
                      </div>
                      <button type="button" disabled={!!startingId || !user} onClick={() => startActivity(activity)} className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[#0A3268] text-white hover:bg-[#082852] disabled:opacity-40 cursor-pointer shrink-0 transition-colors rounded-xs">
                        {startingId === `${activity.type}-${activity.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Bắt đầu học <ArrowUpRight className="w-4 h-4" /></>}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {nextStep && (
              <div className="p-3 bg-slate-50 border border-slate-200 text-xs flex items-start gap-2 text-slate-700">
                <ArrowRight className="w-4 h-4 text-[#0A3268] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-semibold text-[#0A3268] text-xs uppercase tracking-wider block">Sau hành động này sẽ làm gì?</span>
                  <p className="text-xs leading-relaxed text-slate-600">{nextStep}</p>
                </div>
              </div>
            )}
          </div>
        </div>;
      })}
    </div>}
    {activeLecture && (
      <InteractiveLectureModal
        isOpen={true}
        onClose={() => setActiveLecture(null)}
        topicCode={activeLecture.topicCode}
        topicName={activeLecture.topicName}
        weakReason={activeLecture.weakReason}
      />
    )}
  </div>;
}
