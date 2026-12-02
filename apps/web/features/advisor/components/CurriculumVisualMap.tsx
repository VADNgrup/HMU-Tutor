"use client";

import React, { useState, useMemo } from "react";
import {
  LongTermCurriculumPathResponse,
  TopicInCurriculum,
  CourseInCurriculum,
} from "../types/advisor.types";
import {
  CheckCircle2,
  Lock,
  BookOpen,
  ArrowRight,
  GraduationCap,
  FileCheck,
  Stethoscope,
  MessageSquareQuote,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

interface CurriculumVisualMapProps {
  roadmap: LongTermCurriculumPathResponse | null;
  loading: boolean;
  recommendedPaths?: Array<{
    content?: {
      topic_codes?: string[];
      weak_competency?: { competency_code?: string };
      [key: string]: unknown;
    } | null;
  }>;
  onGoToLearningPath?: () => void;
}

export function CurriculumVisualMap({
  roadmap,
  loading,
  recommendedPaths = [],
}: CurriculumVisualMapProps) {
  const [collapsedCourses, setCollapsedCourses] = useState<Record<string, boolean>>({});
  const [expandedTopicCode, setExpandedTopicCode] = useState<string | null>(null);

  const { currentTopicCode, overallStats } = useMemo(() => {
    if (!roadmap?.courses) return { currentTopicCode: null, overallStats: { total: 0, completed: 0, pct: 0 } };

    const recTopicCodes = new Set<string>();
    const recCompCodes = new Set<string>();
    for (const step of recommendedPaths || []) {
      const tCodes = step.content?.topic_codes;
      if (Array.isArray(tCodes)) {
        tCodes.forEach((c) => {
          if (typeof c === "string") recTopicCodes.add(c);
        });
      }
      const cCode = step.content?.weak_competency?.competency_code;
      if (typeof cCode === "string" && cCode) {
        recCompCodes.add(cCode);
      }
    }

    let matchedByRec: string | null = null;
    let fallbackCode: string | null = null;
    let totalTopics = 0;
    let completedTopics = 0;

    for (const c of roadmap.courses) {
      for (const t of c.topics) {
        totalTopics++;
        if (t.is_mastered) completedTopics++;

        if (!matchedByRec && !t.is_mastered && !t.is_locked) {
          const matchesTopic = recTopicCodes.has(t.code);
          const matchesComp = (t.competency_codes || []).some((code) => recCompCodes.has(code));
          if (matchesTopic || matchesComp) {
            matchedByRec = t.code;
          }
        }

        if (!fallbackCode && (t.is_in_progress || (!t.is_mastered && !t.is_locked))) {
          fallbackCode = t.code;
        }
      }
    }

    let currentCode = matchedByRec || fallbackCode;
    if (!currentCode && roadmap.courses[0]?.topics[0]) {
      currentCode = roadmap.courses[0].topics[0].code;
    }

    const pct = totalTopics > 0 ? Math.round((completedTopics / totalTopics) * 100) : 0;
    return {
      currentTopicCode: currentCode,
      overallStats: { total: totalTopics, completed: completedTopics, pct },
    };
  }, [roadmap, recommendedPaths]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-3 text-center h-full">
        <div className="w-8 h-8 border-2 border-blue-200 border-t-[#0A3268] rounded-full animate-spin" />
        <p className="text-xs text-slate-500 font-medium">Đang tải lộ trình học tập...</p>
      </div>
    );
  }

  if (!roadmap || !roadmap.courses || roadmap.courses.length === 0) {
    return (
      <div className="p-8 text-center border border-dashed border-slate-200 m-4 space-y-2">
        <GraduationCap className="w-8 h-8 text-slate-300 mx-auto" />
        <p className="text-xs font-semibold text-slate-700">Chưa có dữ liệu lộ trình tổng quan</p>
        <p className="text-[11px] text-slate-400">Lộ trình sẽ hiển thị khi bạn được phân bổ chuyên khoa đào tạo.</p>
      </div>
    );
  }

  const toggleCourse = (key: string) => {
    setCollapsedCourses((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleTopicExpand = (code: string) => {
    setExpandedTopicCode((prev) => (prev === code ? null : code));
  };

  return (
    <div className="w-full bg-slate-50/40 p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="bg-white border border-slate-200 p-5 sm:p-6 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 shrink-0">
              {roadmap.curriculum_code}
            </span>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
              {roadmap.curriculum_name}
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Khung chương trình đào tạo chuẩn hóa kết hợp giữa Kiến thức lý thuyết & Thực hành ca lâm sàng (Mini-CEX / CBD).
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-slate-100">
          <div className="text-left md:text-right space-y-1">
            <div className="text-xs font-bold text-slate-700">
              Đã hoàn thành: <span className="font-mono text-sm text-[#0A3268]">{overallStats.completed}/{overallStats.total}</span> chuyên đề ({overallStats.pct}%)
            </div>
            <div className="w-48 bg-slate-100 h-2 border border-slate-200">
              <div
                className="bg-[#0A3268] h-full transition-all duration-300"
                style={{ width: `${overallStats.pct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-5">
        {roadmap.courses.map((course, cIdx) => {
          const courseKey = `course-${cIdx}`;
          const isCollapsed = collapsedCourses[courseKey];
          const courseTotal = course.topics.length;
          const courseCompleted = course.topics.filter((t) => t.is_mastered).length;
          const hasActiveTopic = course.topics.some((t) => t.code === currentTopicCode);

          return (
            <div
              key={courseKey}
              className={`bg-white border transition-all shadow-xs ${
                hasActiveTopic ? "border-blue-300 ring-1 ring-blue-100" : "border-slate-200"
              }`}
            >
              <div
                onClick={() => toggleCourse(courseKey)}
                className="px-5 sm:px-6 py-4 flex items-center justify-between cursor-pointer select-none bg-slate-50/90 hover:bg-slate-100/80 border-b border-slate-200 transition-colors gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-slate-400 hover:text-slate-700 transition-colors">
                    {isCollapsed ? (
                      <ChevronRight className="w-4.5 h-4.5" />
                    ) : (
                      <ChevronDown className="w-4.5 h-4.5" />
                    )}
                  </span>
                  <span className="font-mono text-xs font-bold text-blue-900 bg-blue-100 border border-blue-200 px-2.5 py-0.5 shrink-0">
                    HỌC PHẦN {course.round}
                  </span>
                  <h4 className="text-sm sm:text-base font-extrabold text-slate-800 break-words leading-tight">
                    {course.name}
                  </h4>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-semibold text-slate-500">
                    {courseCompleted}/{courseTotal} hoàn thành
                  </span>
                </div>
              </div>

              {!isCollapsed && (
                <div className="divide-y divide-slate-100">
                  {course.topics.map((topic, tIdx) => {
                    const isCurrent = topic.code === currentTopicCode;
                    const isMastered = topic.is_mastered;
                    const isLocked = topic.is_locked;
                    const isExpanded = expandedTopicCode === topic.code;
                    const hasPrereq = topic.prerequisite_names && topic.prerequisite_names.length > 0;

                    const testsCount = topic.theory_tests?.length || 0;
                    const mcCount = topic.minicex_cases?.length || 0;
                    const cbdCount = topic.cbd_cases?.length || 0;

                    return (
                      <div key={topic.code} className="transition-colors">
                        <div
                          onClick={() => toggleTopicExpand(topic.code)}
                          className={`p-4 sm:px-6 flex items-start sm:items-center justify-between gap-4 cursor-pointer transition-all ${
                            isExpanded
                              ? "bg-blue-50/40"
                              : isCurrent
                              ? "bg-amber-50/40 hover:bg-amber-50/60"
                              : "hover:bg-slate-50/80"
                          }`}
                        >
                          <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                            <div className="mt-0.5 sm:mt-0 shrink-0">
                              {isMastered ? (
                                <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                                  <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                                </div>
                              ) : isCurrent ? (
                                <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center animate-pulse">
                                  <BookOpen className="w-3.5 h-3.5 text-amber-700" />
                                </div>
                              ) : isLocked ? (
                                <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center">
                                  <Lock className="w-3.5 h-3.5" />
                                </div>
                              ) : (
                                <div className="w-6 h-6 rounded-full border border-slate-300 text-slate-500 text-xs flex items-center justify-center font-bold">
                                  {tIdx + 1}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <span className="font-mono text-[11px] text-slate-400 font-semibold shrink-0">
                                  {topic.code}
                                </span>
                                <h5
                                  className={`text-sm sm:text-base font-bold break-words leading-snug ${
                                    isCurrent
                                      ? "text-[#0A3268]"
                                      : isLocked
                                      ? "text-slate-600"
                                      : "text-slate-900"
                                  }`}
                                >
                                  {topic.name}
                                </h5>
                              </div>

                              {hasPrereq && (
                                <div className="flex items-center gap-1.5 text-xs text-amber-800 pt-0.5">
                                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  <span>
                                    <strong className="font-semibold">Học trước:</strong> {topic.prerequisite_names?.join(", ")}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 self-center">
                            {isCurrent && (
                              <span className="inline-flex items-center gap-1 px-3 py-1 text-xs font-bold text-amber-900 bg-amber-100/80 border border-amber-300 shadow-2xs">
                                <BookOpen className="w-3.5 h-3.5 text-amber-700" />
                                <span>Bạn cần học</span>
                              </span>
                            )}
                            {isMastered && (
                              <span className="inline-flex items-center gap-1 px-3 py-1 text-xs font-bold text-emerald-800 bg-emerald-100/70 border border-emerald-300">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Hoàn thành</span>
                              </span>
                            )}
                            {isLocked && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-400 bg-slate-100 border border-slate-200">
                                <Lock className="w-3 h-3 text-slate-400" />
                                <span>Đang khóa</span>
                              </span>
                            )}

                            <div className="p-1 text-slate-400 hover:text-slate-700 transition-colors">
                              {isExpanded ? (
                                <ChevronDown className="w-4.5 h-4.5 text-[#0A3268]" />
                              ) : (
                                <ChevronRight className="w-4.5 h-4.5" />
                              )}
                            </div>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="px-5 sm:px-8 py-5 bg-slate-50/90 border-t border-b border-slate-200 space-y-4 text-xs sm:text-sm animate-in fade-in-50 duration-150">
                            {hasPrereq && (
                              <div className="p-3.5 bg-amber-50/90 border border-amber-200 text-amber-950 space-y-1.5">
                                <div className="flex items-center gap-2 font-bold text-xs sm:text-sm">
                                  <ShieldAlert className="w-4 h-4 text-amber-700" />
                                  <span>Yêu cầu hoàn thành trước:</span>
                                </div>
                                <ul className="list-disc pl-6 space-y-1 text-xs sm:text-[13px]">
                                  {topic.prerequisite_names?.map((name, i) => (
                                    <li key={i}>{name}</li>
                                  ))}
                                </ul>
                                {isLocked && (
                                  <div className="flex items-center gap-1.5 text-xs text-amber-800 italic pt-1 border-t border-amber-200/50">
                                    <Lock className="w-3 h-3 text-amber-700 shrink-0" />
                                    <span>Bạn cần hoàn thành các bài học trước ở trên để hệ thống mở khóa bài học này.</span>
                                  </div>
                                )}
                              </div>
                            )}

                            <div className="space-y-2.5">
                              <span className="font-extrabold text-slate-700 text-xs uppercase tracking-wider block">
                                Bài kiểm tra & Ca lâm sàng tương ứng:
                              </span>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <Link
                                  href="/danh-gia"
                                  className="p-3.5 bg-white border border-slate-200 hover:border-blue-500 hover:shadow-xs transition-all flex items-start gap-3 group"
                                >
                                  <div className="w-8 h-8 rounded-none bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 border border-blue-200">
                                    <FileCheck className="w-4.5 h-4.5" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 text-xs sm:text-sm group-hover:text-blue-700 transition-colors truncate">
                                      Trắc nghiệm lý thuyết
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                      {testsCount > 0 ? `${testsCount} bài thi sẵn sàng` : "Lượng giá kiến thức nền"}
                                    </div>
                                  </div>
                                </Link>

                                <Link
                                  href="/danh-gia"
                                  className="p-3.5 bg-white border border-slate-200 hover:border-teal-500 hover:shadow-xs transition-all flex items-start gap-3 group"
                                >
                                  <div className="w-8 h-8 rounded-none bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 border border-teal-200">
                                    <Stethoscope className="w-4.5 h-4.5" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 text-xs sm:text-sm group-hover:text-teal-700 transition-colors truncate">
                                      Khám lâm sàng ảo
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                      {mcCount > 0 ? `${mcCount} ca Mini-CEX` : "Hỏi bệnh & thăm khám"}
                                    </div>
                                  </div>
                                </Link>

                                <Link
                                  href="/danh-gia"
                                  className="p-3.5 bg-white border border-slate-200 hover:border-indigo-500 hover:shadow-xs transition-all flex items-start gap-3 group"
                                >
                                  <div className="w-8 h-8 rounded-none bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 border border-indigo-200">
                                    <MessageSquareQuote className="w-4.5 h-4.5" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 text-xs sm:text-sm group-hover:text-indigo-700 transition-colors truncate">
                                      Biện luận ca bệnh
                                    </div>
                                    <div className="text-[11px] text-slate-500 mt-0.5">
                                      {cbdCount > 0 ? `${cbdCount} bộ ca bệnh CBD` : "Vấn đáp chẩn đoán"}
                                    </div>
                                  </div>
                                </Link>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
