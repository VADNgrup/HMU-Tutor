"use client";

import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { 
  Compass, 
  HelpCircle, 
  ArrowRight, 
  BookOpen, 
  CheckCircle2, 
  Loader2, 
  ArrowUpRight 
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";
import { useAuth } from "@/context/AuthContext";
import { startTheorySession } from "@/features/assessment/services/assessment.api";
import { createClinicalAssessmentSession } from "@/features/minicex/services/mini-cex.api";
import { formatAssessmentError } from "@/features/assessment/utils/assessment-error";
import { toast } from "sonner";
import { LearningPathStepResponse } from "../types/dashboard.types";
import { LearningPathActivity } from "@/features/advisor/types/advisor.types";

interface LearningPathCardProps {
  steps: LearningPathStepResponse[];
  loading: boolean;
}

export function LearningPathCard({ steps, loading }: LearningPathCardProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [startingId, setStartingId] = useState<string | null>(null);

  const startActivity = async (activity: LearningPathActivity) => {
    if (!user || startingId) return;
    setStartingId(`${activity.type}-${activity.id}`);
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
      toast.error(info.title, { description: info.description, duration: 7000 });
    } finally {
      setStartingId(null);
    }
  };

  return (
    <Card className="rounded-none border-slate-200 bg-white shadow-none h-[520px] max-h-[520px] flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between py-4 px-6 border-b border-slate-100 shrink-0">
        <div className="flex items-center gap-3.5">
          <Compass className="w-6 h-6 text-blue-600 stroke-[2.2] shrink-0" />
          <div>
            <CardTitle className="text-lg font-bold text-slate-900 tracking-normal">
              Lộ trình học tập đề xuất
            </CardTitle>
            <p className="text-sm text-slate-500 mt-1">
              Chuỗi hành động khắc phục lỗ hổng năng lực theo mô hình thích ứng
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 p-5 overflow-y-auto flex flex-col justify-start">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner size={32} />
          </div>
        ) : steps.length === 0 ? (
          <div className="p-8 text-center rounded-none border border-dashed border-slate-200 bg-slate-50/50 space-y-3 h-full flex flex-col items-center justify-center">
            <Image
              src="/empty.png"
              alt="Chưa có nhiệm vụ"
              width={160}
              height={160}
              className="object-contain opacity-90 mx-auto"
            />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                Chưa có nhiệm vụ học tập được giao
              </p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                Hoàn thành các bài kiểm tra hoặc ca lâm sàng ban đầu để hệ thống định vị lỗ hổng và kiến tạo lộ trình cá nhân hóa.
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 w-full">
            {steps.map((step, idx) => {
              const content = step.content as Record<string, any> | null;
              const whyReason = content?.why_reason || content?.description || step.reason;
              const nextStep = content?.next_step;
              const activities: LearningPathActivity[] = [
                ...(content?.theory_tests || []),
                ...(content?.assessments || []),
              ];
              const readings = content?.reading_materials || [];
              const weakCompetency = content?.weak_competency;
              const weakTopic = content?.weak_topic;

              return (
                <div key={step.id || idx} className="py-4 first:pt-1 last:pb-1 space-y-4">
                  <div className="flex items-start gap-3">
                    <span className="w-7 h-7 bg-[#0A3268] text-white flex items-center justify-center text-sm font-bold shrink-0 mt-0.5">
                      {step.step_order}
                    </span>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                        {content?.title ||
                          (weakTopic
                            ? `${weakTopic.topic_code}${weakTopic.topic_name ? ` — ${weakTopic.topic_name}` : ""}`
                            : `Bước ${step.step_order}`)}
                      </h4>
                      {weakCompetency && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-slate-400">Trọng tâm năng lực:</span>
                          <span className="font-bold text-[#0A3268]">
                            {weakCompetency.competency_name || weakCompetency.competency_code}
                          </span>
                          {weakCompetency.level !== null && weakCompetency.level !== undefined && (
                            <span className="px-2 py-0.5 bg-blue-50 text-blue-700 font-semibold border border-blue-200 text-[11px]">
                              Mức {weakCompetency.level}/5
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pl-10 space-y-3.5">
                    {whyReason && (
                      <div className="p-3 bg-amber-50/60 border border-amber-200/80 space-y-1 text-xs">
                        <div className="flex items-center gap-1.5 text-amber-900 font-bold">
                          <HelpCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          <span>Tại sao cần hành động này?</span>
                        </div>
                        <p className="text-amber-900/90 leading-relaxed text-[11.5px]">{whyReason}</p>
                      </div>
                    )}

                    {readings.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                          <BookOpen className="w-3.5 h-3.5 text-blue-700" />
                          <span>1. Tài liệu cần đọc & nghiên cứu</span>
                        </div>
                        <div className="space-y-1.5">
                          {readings.map((doc: any) => (
                            <div
                              key={doc.id}
                              className="p-2.5 bg-slate-50 border border-slate-200 flex items-center justify-between text-xs hover:border-[#0A3268] transition-colors"
                            >
                              <div className="space-y-0.5 min-w-0 pr-2">
                                <p className="font-semibold text-slate-900 truncate">{doc.title}</p>
                                <p className="text-[11px] text-slate-400">
                                  {doc.category} · {doc.publisher || "Bộ môn"}
                                </p>
                              </div>
                              <Link
                                href="/tai-lieu"
                                className="text-[11px] text-[#0A3268] font-bold hover:underline shrink-0 flex items-center gap-1"
                              >
                                <span>Xem tài liệu</span>
                                <ArrowRight className="w-3 h-3" />
                              </Link>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>2. Bài kiểm tra & Ca bệnh thực hành</span>
                      </div>
                      {!activities.length ? (
                        <p className="text-xs text-slate-500">
                          Chưa có bài thi hoặc ca bệnh phù hợp cho bước này.
                        </p>
                      ) : (
                        activities.map((activity) => (
                          <div
                            key={`${activity.type}-${activity.id}`}
                            className="bg-blue-50/50 border border-blue-100 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <p className="text-sm font-semibold text-slate-900 break-words">
                                {activity.title}
                              </p>
                              <p className="text-xs text-slate-500">
                                {activity.type === "theory_test"
                                  ? "Lý thuyết"
                                  : activity.type === "mini_cex"
                                  ? "Mini-CEX"
                                  : "CBD"}{" "}
                                · {activity.code} · v{activity.version}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={!!startingId || !user}
                              onClick={() => startActivity(activity)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-none bg-[#0A3268] text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              {startingId === `${activity.type}-${activity.id}` ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <>
                                  <span>Bắt đầu học</span>
                                  <ArrowUpRight className="w-4 h-4" />
                                </>
                              )}
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    {nextStep && (
                      <div className="p-2.5 bg-blue-50/40 border border-blue-200/60 text-xs flex items-start gap-2 text-slate-700">
                        <ArrowRight className="w-3.5 h-3.5 text-[#0A3268] shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <span className="font-bold text-[#0A3268] text-[11px] uppercase tracking-wider block">
                            Sau hành động này sẽ làm gì?
                          </span>
                          <p className="text-[11.5px] leading-relaxed text-slate-600">{nextStep}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
