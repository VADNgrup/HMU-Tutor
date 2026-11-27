"use client";

import { useState, useEffect } from "react";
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
  Stethoscope,
  Play,
  Sparkles,
  Flag,
  Lock,
  BookMarked,
  Target,
  Zap,
  CheckCircle,
  ListChecks,
  ChevronDown,
  ChevronRight,
  MousePointerClick,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { Spinner } from "@/components/common/Spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { startTheorySession } from "@/features/assessment/services/assessment.api";
import { createClinicalAssessmentSession } from "@/features/minicex/services/mini-cex.api";
import { formatAssessmentError } from "@/features/assessment/utils/assessment-error";
import { toast } from "sonner";
import {
  LearningPathActivity,
  LearningPathReadingMaterial,
  LearningPathStepResponse,
} from "../types/advisor.types";
import { InteractiveLectureView } from "./InteractiveLectureView";

type RoadmapActionItem =
  | {
      kind: "lecture";
      id: string;
      phaseLabel: string;
      badgeLabel: string;
      shortType: string;
      title: string;
      subtitle: string;
      code?: string;
      topicCode: string;
      topicName: string;
    }
  | {
      kind: "reading";
      id: string;
      phaseLabel: string;
      badgeLabel: string;
      shortType: string;
      title: string;
      subtitle: string;
      code?: string;
      doc: LearningPathReadingMaterial;
    }
  | {
      kind: "practice";
      id: string;
      phaseLabel: string;
      badgeLabel: string;
      shortType: string;
      title: string;
      subtitle: string;
      code: string;
      activity: LearningPathActivity;
    };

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
  const [mounted, setMounted] = useState(false);
  const [selectedActionId, setSelectedActionId] = useState<string | null>(null);
  const [activeLecture, setActiveLecture] = useState<{
    topicCode: string;
    topicName: string;
    weakReason?: string;
  } | null>(null);

  useEffect(() => {
    setMounted(false);
    setSelectedActionId(null);
    const timer = requestAnimationFrame(() => {
      setMounted(true);
    });
    return () => cancelAnimationFrame(timer);
  }, [steps]);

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
  const nextMilestone = content?.next_milestone;
  const unlockedTopics = content?.unlocked_topics || [];

  const lecture = content?.weak_topic;
  const readings = content?.reading_materials || [];
  const theoryTests = content?.theory_tests || [];
  const assessments = content?.assessments || [];

  if (activeLecture) {
    return (
      <div className="w-full h-full min-h-[600px] flex flex-col bg-white animate-in fade-in duration-300">
        <InteractiveLectureView
          onClose={() => setActiveLecture(null)}
          topicCode={activeLecture.topicCode}
          topicName={activeLecture.topicName}
          weakReason={activeLecture.weakReason}
        />
      </div>
    );
  }

  // Xây dựng chuỗi các Bước hành động trên Roadmap dọc
  const roadmapActions: RoadmapActionItem[] = [];

  if (lecture) {
    roadmapActions.push({
      kind: "lecture",
      id: `lecture-${lecture.topic_code}`,
      phaseLabel: "Học lý thuyết cốt lõi & Khắc phục lỗi sai",
      badgeLabel: "BÀI GIẢNG TƯƠNG TÁC",
      shortType: "Bài giảng tương tác",
      title: lecture.topic_name || lecture.topic_code,
      subtitle: "Tổng hợp các câu hỏi hay làm sai, thuyết minh AI và tích hợp giáo trình tài liệu y khoa.",
      code: lecture.topic_code,
      topicCode: lecture.topic_code,
      topicName: lecture.topic_name || lecture.topic_code,
    });
  }

  theoryTests.forEach((test) => {
    roadmapActions.push({
      kind: "practice",
      id: `theory-${test.id}`,
      phaseLabel: "Lượng giá kiến thức lý thuyết",
      badgeLabel: "BÀI THI LÝ THUYẾT",
      shortType: "Bài thi Lý thuyết",
      title: test.title,
      subtitle: "Bài kiểm tra trắc nghiệm chuẩn IRT nhằm đánh giá mức độ nắm vững kiến thức vừa ôn tập.",
      code: test.code,
      activity: test,
    });
  });

  // Deduplicate assessments by activity code if multiple versions exist
  const seenAssessmentCodes = new Set<string>();
  assessments.forEach((ca) => {
    if (ca.code && seenAssessmentCodes.has(ca.code)) {
      return;
    }
    if (ca.code) {
      seenAssessmentCodes.add(ca.code);
    }
    const isMiniCex = ca.type === "mini_cex";
    roadmapActions.push({
      kind: "practice",
      id: `ca-${ca.type}-${ca.id}`,
      phaseLabel: isMiniCex ? "Thực hành thăm khám lâm sàng" : "Thảo luận ca bệnh chuyên sâu",
      badgeLabel: isMiniCex ? "TRẠM MINI-CEX" : "TRẠM THẢO LUẬN CBD",
      shortType: isMiniCex ? "Ca lâm sàng Mini-CEX" : "Ca thảo luận CBD",
      title: ca.title,
      subtitle: isMiniCex
        ? "Tương tác hỏi bệnh, khám lâm sàng và xử trí trên bệnh nhân ảo AI theo thời gian thực."
        : "Phân tích lập luận lâm sàng, chẩn đoán phân biệt và phác đồ điều trị qua bộ câu hỏi CBD.",
      code: ca.code,
      activity: ca,
    });
  });

  const getNodeTheme = (item: RoadmapActionItem) => {
    if (item.kind === "lecture") {
      return {
        nodeBg: "bg-gradient-to-br from-amber-400 via-amber-500 to-amber-600 text-slate-950",
        ringColor: "ring-amber-400/25",
        activeRing: "ring-4 ring-amber-500/40 scale-105",
        badgeBg: "bg-amber-50 text-amber-800 border-amber-200",
        nodeCardIdle: "border-slate-200 hover:border-amber-400 bg-white",
        nodeCardActive: "border-amber-400 bg-amber-50/20 shadow-md",
        accentBar: "bg-amber-500",
        icon: GraduationCap,
        iconColor: "text-amber-600",
      };
    }
    if (item.kind === "reading") {
      return {
        nodeBg: "bg-gradient-to-br from-orange-500 via-orange-600 to-red-600 text-white",
        ringColor: "ring-orange-500/25",
        activeRing: "ring-4 ring-orange-500/40 scale-105",
        badgeBg: "bg-orange-50 text-orange-800 border-orange-200",
        nodeCardIdle: "border-slate-200 hover:border-orange-400 bg-white",
        nodeCardActive: "border-orange-400 bg-orange-50/20 shadow-md",
        accentBar: "bg-orange-500",
        icon: BookOpen,
        iconColor: "text-orange-600",
      };
    }
    if (item.activity.type === "theory_test") {
      return {
        nodeBg: "bg-gradient-to-br from-blue-600 via-[#0A3268] to-slate-900 text-white",
        ringColor: "ring-blue-600/25",
        activeRing: "ring-4 ring-[#0A3268]/35 scale-105",
        badgeBg: "bg-blue-50 text-[#0A3268] border-blue-200",
        nodeCardIdle: "border-slate-200 hover:border-[#0A3268] bg-white",
        nodeCardActive: "border-[#0A3268] bg-blue-50/20 shadow-md",
        accentBar: "bg-[#0A3268]",
        icon: FileText,
        iconColor: "text-[#0A3268]",
      };
    }
    if (item.activity.type === "mini_cex") {
      return {
        nodeBg: "bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 text-white",
        ringColor: "ring-emerald-500/25",
        activeRing: "ring-4 ring-emerald-500/35 scale-105",
        badgeBg: "bg-emerald-50 text-emerald-800 border-emerald-200",
        nodeCardIdle: "border-slate-200 hover:border-emerald-500 bg-white",
        nodeCardActive: "border-emerald-500 bg-emerald-50/20 shadow-md",
        accentBar: "bg-emerald-600",
        icon: Stethoscope,
        iconColor: "text-emerald-600",
      };
    }
    return {
      nodeBg: "bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 text-white",
      ringColor: "ring-indigo-500/25",
      activeRing: "ring-4 ring-indigo-500/35 scale-105",
      badgeBg: "bg-indigo-50 text-indigo-800 border-indigo-200",
      nodeCardIdle: "border-slate-200 hover:border-indigo-500 bg-white",
      nodeCardActive: "border-indigo-500 bg-indigo-50/20 shadow-md",
      accentBar: "bg-indigo-600",
      icon: Activity,
      iconColor: "text-indigo-600",
    };
  };

  return (
    <TooltipProvider delay={100}>
      <div className={`p-4 sm:p-6 space-y-6 ${borderless ? "bg-white" : "border border-slate-200 bg-white shadow-xs"}`}>
        {startError && <p role="alert" className="text-sm text-red-600">{startError}</p>}

        {/* Header tổng quan Lộ trình ngắn hạn */}
        <div
          className={`space-y-3 border-b border-slate-200 pb-4 transition-all duration-500 ${
            mounted ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 break-words pt-0.5">
                {content?.title || `Lộ trình cải thiện: ${lecture?.topic_name || "Chuyên đề Y khoa"}`}
              </h3>

              {content?.weak_competency && (
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600">
                  <span>Năng lực trọng tâm:</span>
                  <span className="font-bold text-[#0A3268] break-words">
                    {content.weak_competency.competency_name || content.weak_competency.competency_code}
                  </span>
                  {content.weak_competency.level !== null && (
                    <span className="px-2 py-0.5 bg-blue-50 text-[#0A3268] font-bold border border-blue-200 text-xs">
                      Hiện tại: Mức {content.weak_competency.level}/5
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {whyReason && (
            <div className="p-3 bg-amber-50/70 border-l-4 border-amber-500 border-y border-r border-amber-200/80 text-xs text-slate-700 flex items-start gap-2">
              <HelpCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <span className="font-bold text-amber-950 mr-1">Chẩn đoán lỗ hổng:</span>
                <span className="leading-relaxed break-words">{whyReason}</span>
              </div>
            </div>
          )}
        </div>

        {/* ================= VERTICAL ROADMAP PATH (DẠNG DỌC) ================= */}
        <div className="relative pl-20 sm:pl-24 pr-2 sm:pr-4 py-4 w-full">
          {/* Trục đường dẫn dọc nối các bước */}
          <div
            className={`absolute left-8 sm:left-10 top-10 bottom-10 w-1.5 bg-gradient-to-b from-amber-400 via-[#0A3268] to-emerald-600 rounded-full transition-transform duration-1000 ease-out ${
              mounted ? "scale-y-100" : "scale-y-0"
            }`}
          />

          <div className="space-y-5">
            {roadmapActions.map((item, idx) => {
              const stepNum = idx + 1;
              const theme = getNodeTheme(item);
              const IconComponent = theme.icon;
              const isSelected = selectedActionId === item.id;
              const isStarting =
                item.kind === "practice" && startingId === `${item.activity.type}-${item.activity.id}`;

              return (
                <div
                  key={item.id}
                  style={{ transitionDelay: `${idx * 60 + 50}ms` }}
                  className={`relative transition-all duration-500 ease-out ${
                    mounted ? "opacity-100 translate-x-0" : "opacity-0 translate-x-4"
                  }`}
                >
                  {/* Mốc Bước N trên trục dọc (Badge to, rõ nét, hiệu ứng 3D đổ bóng) */}
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedActionId((prev) => (prev === item.id ? null : item.id))
                          }
                          className={`absolute -left-18 sm:-left-20 top-2.5 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex flex-col items-center justify-center shadow-lg border-2 border-white z-10 cursor-pointer transition-all duration-300 ${
                            theme.nodeBg
                          } ${
                            isSelected
                              ? "ring-4 ring-[#0A3268]/40 scale-110 shadow-xl"
                              : "hover:scale-108 hover:shadow-xl ring-2 ring-slate-200"
                          }`}
                        >
                          <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider opacity-90 leading-none">
                            Bước
                          </span>
                          <span className="text-lg sm:text-2xl font-black leading-none mt-1">
                            {stepNum}
                          </span>
                        </button>
                      }
                    />
                    <TooltipContent
                      side="right"
                      sideOffset={14}
                      className="max-w-sm bg-white/98 backdrop-blur-md text-slate-800 p-3.5 rounded-xl shadow-2xl border border-slate-200/90 space-y-1.5 z-50 animate-in fade-in zoom-in-95 duration-150"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                        <span className="text-[11px] font-bold text-[#0A3268] uppercase tracking-wider">
                          Bước {stepNum} • {item.phaseLabel}
                        </span>
                        {item.code && (
                          <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                            {item.code}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-slate-900 leading-snug break-words">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-600 leading-relaxed break-words">
                        {item.subtitle}
                      </p>
                    </TooltipContent>
                  </Tooltip>

                  {/* Đường nối ngang từ mốc bước vào thẻ Card */}
                  <div
                    className={`absolute -left-4 sm:-left-5 top-9 sm:top-10 w-4 sm:w-5 h-0.5 transition-colors ${
                      isSelected ? "bg-[#0A3268]" : "bg-slate-300"
                    }`}
                  />

                  {/* Thẻ Bước Roadmap (Thoáng đãng, hiển thị đầy đủ tiêu đề không bị cụt) */}
                  <div
                    className={`relative overflow-hidden rounded-xl border transition-all duration-300 ${
                      isSelected
                        ? "border-[#0A3268] bg-blue-50/15 shadow-md ring-1 ring-[#0A3268]/20"
                        : "border-slate-200 hover:border-slate-300 hover:shadow-xs bg-white"
                    }`}
                  >
                    <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${theme.accentBar}`} />

                    {/* Header của thẻ Bước - Click để mở/đóng chi tiết */}
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedActionId((prev) => (prev === item.id ? null : item.id))
                      }
                      className="w-full text-left pl-5 pr-4 py-4 flex items-start sm:items-center justify-between gap-3 cursor-pointer select-none group"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold uppercase tracking-wider border rounded-md shrink-0 ${theme.badgeBg}`}
                          >
                            <IconComponent className={`w-4 h-4 ${theme.iconColor}`} />
                            {item.shortType}
                          </span>

                          {item.code && (
                            <span className="text-[11px] font-mono text-slate-400 bg-slate-50 px-2 py-0.5 rounded border border-slate-200/80">
                              {item.code}
                            </span>
                          )}
                        </div>

                        <div className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-[#0A3268] break-words leading-snug transition-colors pr-2">
                          {item.title}
                        </div>

                        {/* Subtitle hiển thị rõ nét dạng preview 1-2 dòng khi chưa mở rộng */}
                        {!isSelected && (
                          <p className="text-xs sm:text-sm text-slate-500 line-clamp-2 leading-relaxed break-words">
                            {item.subtitle}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pt-1 sm:pt-0">
                        <span className="hidden md:inline-block text-xs font-semibold text-slate-400 group-hover:text-[#0A3268] transition-colors">
                          {isSelected ? "Thu gọn" : "Xem chi tiết"}
                        </span>
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                            isSelected
                              ? "bg-[#0A3268] text-white shadow-xs"
                              : "bg-slate-100 text-slate-500 group-hover:bg-blue-50 group-hover:text-[#0A3268]"
                          }`}
                        >
                          {isSelected ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Khung nội dung chi tiết & Nút hành động mở ra khi click */}
                    {isSelected && (
                      <div className="px-5 pb-5 pt-3.5 border-t border-slate-100 bg-slate-50/40 space-y-4 animate-in fade-in slide-in-from-top-1 duration-200">
                        <div className="space-y-1">
                          <span className="text-xs font-semibold text-slate-500">
                            Mục tiêu giai đoạn: {item.phaseLabel}
                          </span>
                          <p className="text-sm text-slate-700 leading-relaxed break-words">
                            {item.subtitle}
                          </p>
                        </div>

                        <div className="flex items-center justify-end gap-3 pt-2">
                          {item.kind === "lecture" && (
                            <button
                              type="button"
                              onClick={() =>
                                setActiveLecture({
                                  topicCode: item.topicCode,
                                  topicName: item.topicName,
                                  weakReason: whyReason || undefined,
                                })
                              }
                              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0A3268] hover:bg-blue-800 text-white text-xs sm:text-sm font-bold rounded-lg cursor-pointer shadow-xs transition-all"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              <span>Vào học bài giảng tương tác</span>
                            </button>
                          )}

                          {item.kind === "reading" && (
                            <a
                              href={`/tai-lieu?q=${encodeURIComponent(item.doc.title)}`}
                              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0A3268] hover:bg-blue-800 text-white text-xs sm:text-sm font-bold rounded-lg cursor-pointer shadow-xs transition-all"
                            >
                              <BookOpen className="w-4 h-4" />
                              <span>Đọc tài liệu / giáo trình</span>
                            </a>
                          )}

                          {item.kind === "practice" && (
                            <button
                              type="button"
                              disabled={!!startingId || !user}
                              onClick={() => startActivity(item.activity)}
                              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0A3268] hover:bg-blue-800 text-white text-xs sm:text-sm font-bold rounded-lg cursor-pointer shadow-xs transition-all disabled:opacity-40"
                            >
                              {isStarting ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Đang khởi tạo bài thi...</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-4 h-4 fill-current" />
                                  <span>Bắt đầu làm bài / Thực hành</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Mốc Đích đến ở cuối trục dọc */}
            {nextStep && (
              <div
                style={{ transitionDelay: `${roadmapActions.length * 60 + 80}ms` }}
                className={`relative pt-2 transition-all duration-500 ease-out ${
                  mounted ? "opacity-100 translate-x-0" : "opacity-0 translate-x-4"
                }`}
              >
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedActionId((prev) => (prev === "goal-node" ? null : "goal-node"))
                        }
                        className="absolute -left-18 sm:-left-20 top-2 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shadow-lg border-2 border-white ring-2 ring-emerald-200 z-10 cursor-pointer hover:scale-108 transition-all"
                      >
                        <Flag className="w-6 h-6" />
                      </button>
                    }
                  />
                  <TooltipContent
                    side="right"
                    sideOffset={14}
                    className="max-w-sm bg-white/98 backdrop-blur-md text-slate-800 p-3.5 rounded-xl shadow-2xl border border-slate-200/90 space-y-1.5 z-50"
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block border-b border-slate-100 pb-1">
                      Mục tiêu đạt được sau lộ trình
                    </span>
                    <p className="text-xs text-slate-700 leading-relaxed break-words">{nextStep}</p>
                  </TooltipContent>
                </Tooltip>

                <div className="absolute -left-4 sm:-left-5 top-9 sm:top-10 w-4 sm:w-5 h-0.5 bg-emerald-400" />

                <div
                  onClick={() =>
                    setSelectedActionId((prev) => (prev === "goal-node" ? null : "goal-node"))
                  }
                  className="rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 pl-5 pr-4 py-4 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span className="text-xs sm:text-sm font-bold text-emerald-950 uppercase tracking-wider">
                        Đích đến: Hoàn thành lộ trình &amp; Chuẩn hóa năng lực
                      </span>
                    </div>
                    <span className="text-xs text-emerald-700 font-semibold">
                      {selectedActionId === "goal-node" ? "Thu gọn" : "Xem mục tiêu"}
                    </span>
                  </div>

                  {selectedActionId === "goal-node" && (
                    <div className="mt-4 pt-4 border-t border-slate-200/80 space-y-4 animate-in fade-in duration-200">
                      {/* Subtitle / summary text */}
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {nextStep}
                      </p>

                      {/* AI Next Milestone Card - Modern Slate & HMU Navy theme */}
                      {nextMilestone && (
                        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm space-y-5">
                          {/* Top Header */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/70">
                                  Chuyên đề kế tiếp
                                </span>
                                <span className="font-mono text-xs font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                                  {nextMilestone.topic_code}
                                </span>
                                {nextMilestone.course_name && (
                                  <span className="text-xs text-slate-400">
                                    • {nextMilestone.course_name}
                                  </span>
                                )}
                              </div>
                              <h4 className="text-base sm:text-lg font-bold text-slate-900 mt-1.5">
                                {nextMilestone.topic_name}
                              </h4>
                            </div>

                            <div className="flex items-center gap-2 self-start sm:self-center">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                                <Lock className="w-3.5 h-3.5 text-amber-600" />
                                Mở khóa khi đạt chuẩn
                              </span>
                            </div>
                          </div>

                          {/* Two Cards: Key Points & Activities */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Card 1: Key Learning Points */}
                            {nextMilestone.key_learning_points && nextMilestone.key_learning_points.length > 0 && (
                              <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 p-4 space-y-3">
                                <div className="flex items-center gap-2 text-slate-800">
                                  <div className="w-6 h-6 rounded-md bg-blue-100/80 text-[#0A3268] flex items-center justify-center shrink-0">
                                    <Target className="w-3.5 h-3.5" />
                                  </div>
                                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                                    Nội dung trọng tâm cần đạt
                                  </span>
                                </div>
                                <div className="space-y-2">
                                  {nextMilestone.key_learning_points.map((pt, idx) => (
                                    <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#0A3268] mt-1.5 shrink-0" />
                                      <span>{pt}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Card 2: Upcoming Activities */}
                            {nextMilestone.upcoming_activities && nextMilestone.upcoming_activities.length > 0 && (
                              <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 p-4 space-y-3">
                                <div className="flex items-center gap-2 text-slate-800">
                                  <div className="w-6 h-6 rounded-md bg-emerald-100/80 text-emerald-700 flex items-center justify-center shrink-0">
                                    <ListChecks className="w-3.5 h-3.5" />
                                  </div>
                                  <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                                    Hoạt động thực hành chờ đón
                                  </span>
                                </div>
                                <div className="space-y-2">
                                  {nextMilestone.upcoming_activities.map((act, idx) => (
                                    <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mt-1.5 shrink-0" />
                                      <span>{act}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
