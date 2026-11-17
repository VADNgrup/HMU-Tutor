"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Compass, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Spinner } from "@/components/common/Spinner";
import { startTheorySession } from "@/features/assessment/services/assessment.api";
import { createClinicalAssessmentSession } from "@/features/minicex/services/mini-cex.api";
import { formatAssessmentError } from "@/features/assessment/utils/assessment-error";
import { toast } from "sonner";
import { LearningPathActivity, LearningPathStepResponse } from "../types/advisor.types";

export function AdvisorLearningPathCard({ steps, loading, error, borderless = false }: {
  steps: LearningPathStepResponse[]; loading: boolean; error: string; borderless?: boolean;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startError, setStartError] = useState("");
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
        return <div key={step.id} className="py-3.5 first:pt-1 last:pb-1 space-y-3">
          <div className="flex items-start gap-3">
            <span className="w-7 h-7 bg-[#0A3268] text-white flex items-center justify-center text-sm font-bold shrink-0 mt-0.5">{step.step_order}</span>
            <div className="space-y-1.5 min-w-0">
              <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">{content?.title || content?.topic || (content?.weak_topic ? `${content.weak_topic.topic_code}${content.weak_topic.topic_name ? ` — ${content.weak_topic.topic_name}` : ''}` : `Bước ${step.step_order}`)}</h4>
              {(content?.description || step.reason) && <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{content?.description || step.reason}</p>}
              {content?.weak_competency && <p className="text-xs text-slate-700"><span className="text-slate-400">Trọng tâm: </span><span className="font-semibold text-[#0A3268]">{content.weak_competency.competency_code}{content.weak_competency.competency_name && ` \u2014 ${content.weak_competency.competency_name}`}</span>{content.weak_competency.level !== null && ` · Level ${content.weak_competency.level}`}</p>}
              {!!content?.topic_codes?.length && <p className="text-xs text-slate-500">Chủ đề cần ôn: {content.topic_codes.join(', ')}</p>}
            </div>
          </div>
          <div className="pl-10 space-y-2">
            {!activities.length && <p className="text-xs text-slate-500">Chưa có bài thi hoặc ca bệnh phù hợp cho bước này.</p>}
            {activities.map((activity) => <div key={`${activity.type}-${activity.id}`} className="bg-blue-50/50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0"><p className="text-sm font-semibold text-slate-900 break-words">{activity.title}</p><p className="text-xs text-slate-500">{activity.type === 'theory_test' ? 'Lý thuyết' : activity.type === 'mini_cex' ? 'Mini-CEX' : 'CBD'} · {activity.code} · v{activity.version}</p></div>
              <button type="button" disabled={!!startingId || !user} onClick={() => startActivity(activity)} className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-none bg-[#0A3268] text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer shrink-0">
                {startingId === `${activity.type}-${activity.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Bắt đầu học<ArrowUpRight className="w-4 h-4" /></>}
              </button>
            </div>)}
          </div>
        </div>;
      })}
    </div>}
  </div>;
}
