"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Sparkles,
  Bot,
  AlertCircle,
  TrendingUp,
} from "lucide-react";
import { Spinner } from "@/components/common/Spinner";
import { fetchMyLongTermCurriculumPath } from "../services/advisor.api";
import { LongTermCurriculumPathResponse } from "../types/advisor.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function CurriculumPathListView({
  specialtyCode,
  borderless = false,
}: {
  specialtyCode?: string;
  borderless?: boolean;
}) {
  const [data, setData] = useState<LongTermCurriculumPathResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingAi, setLoadingAi] = useState(false);
  const [error, setError] = useState("");
  const [collapsedCourses, setCollapsedCourses] = useState<Record<string, boolean>>({});

  const loadData = async (withAi = false) => {
    try {
      if (withAi) {
        setLoadingAi(true);
      } else {
        setLoading(true);
      }
      setError("");
      const res = await fetchMyLongTermCurriculumPath(specialtyCode, withAi);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được lộ trình đào tạo.");
    } finally {
      setLoading(false);
      setLoadingAi(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, [specialtyCode]);

  const toggleCourse = (code: string) => {
    setCollapsedCourses((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  if (loading) {
    return (
      <div className={`p-8 flex justify-center items-center ${borderless ? "bg-white" : "border border-slate-200 bg-white"}`}>
        <Spinner text="Đang tải khung chương trình đào tạo..." />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={`p-8 text-center ${borderless ? "bg-white" : "border border-slate-200 bg-white"}`}>
        <GraduationCap className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h4 className="text-base font-bold text-slate-800">Chưa có khung chương trình đào tạo</h4>
        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
          {error || "Chưa có thông tin khung chương trình BSNT cho chuyên ngành này."}
        </p>
      </div>
    );
  }

  return (
    <div className={`p-4 sm:p-6 space-y-6 animate-in fade-in duration-300 ${borderless ? "bg-white" : "border border-slate-200 bg-white shadow-xs"}`}>
      {/* Header tổng quan chương trình & Nút AI Advisor */}
      <div className="border-b border-slate-200 pb-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 bg-blue-50 text-[#0A3268] border border-blue-200">
                {data.curriculum_code}
              </span>
              <span className="text-xs text-slate-400 font-mono">Phiên bản v{data.version}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1">
              {data.curriculum_name}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              disabled={loadingAi}
              onClick={() => loadData(true)}
              className="h-10 px-4 bg-[#0A3268] hover:bg-blue-800 text-white font-bold text-xs gap-2 rounded-none cursor-pointer shadow-xs transition-all"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>{loadingAi ? "AI đang phân tích..." : "AI Tối ưu hóa Lộ trình"}</span>
            </Button>

            <div className="text-right">
              <span className="text-xs text-slate-500 block">Tiến độ hoàn thành</span>
              <span className="text-lg font-black font-mono text-[#0A3268]">
                {data.completed_topics} / {data.total_topics} bài ({data.overall_progress_percentage}%)
              </span>
            </div>
          </div>
        </div>

        {/* Thanh progress bar tổng thể */}
        <div className="w-full bg-slate-100 h-2.5 overflow-hidden">
          <div
            className="bg-[#0A3268] h-full transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(0, data.overall_progress_percentage))}%` }}
          />
        </div>
      </div>

      {/* Block AI Cố vấn & Cá nhân hóa Lộ trình dài hạn */}
      {data.ai_advice && (
        <div className="p-5 bg-blue-50/40 border border-blue-200 shadow-xs space-y-4 rounded-none animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="flex items-center gap-2 text-[#0A3268] font-bold text-sm border-b border-blue-100 pb-2.5">
            <Bot className="w-5 h-5 text-[#0A3268]" />
            <span>Phân tích &amp; Đề xuất Cá nhân hóa từ Cố vấn AI</span>
            <Badge className="bg-blue-100 text-[#0A3268] font-mono text-[10px] ml-auto rounded-none border-blue-200">
              AI MENTOR
            </Badge>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
            {data.ai_advice.analysis_summary}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="space-y-3">
              <div className="p-3 bg-white border border-slate-200 space-y-1.5 shadow-2xs">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                  Học phần / Chuyên đề ưu tiên hoàn thành trước:
                </span>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {data.ai_advice.priority_order.map((item, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 bg-blue-50 text-[#0A3268] border border-blue-200 text-xs font-bold font-mono"
                    >
                      #{idx + 1} {item}
                    </span>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-white border border-slate-200 space-y-1.5 shadow-2xs">
                <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  Trọng tâm cần rèn luyện xuyên suốt:
                </span>
                <ul className="text-xs text-slate-600 space-y-1 list-disc list-inside pt-0.5">
                  {data.ai_advice.weak_areas_highlight.map((wa, idx) => (
                    <li key={idx} className="leading-snug">{wa}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-3 bg-white border border-slate-200 space-y-2.5 shadow-2xs">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-[#0A3268]" />
                Lộ trình phân bổ theo các giai đoạn BSNT:
              </span>
              <div className="space-y-2 pt-0.5">
                {data.ai_advice.semester_recommendations.map((sem, sIdx) => (
                  <div key={sIdx} className="p-2.5 bg-slate-50 border border-slate-100 text-xs space-y-1">
                    <span className="font-bold text-[#0A3268] block">
                      {sem.stage_name}
                    </span>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      {sem.advice}
                    </p>
                    {sem.target_courses && sem.target_courses.length > 0 && (
                      <div className="text-[10px] text-slate-400 italic">
                        Môn mục tiêu: {sem.target_courses.join(", ")}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Danh sách các Học phần theo thứ tự đào tạo (Dạng List chuẩn) */}
      <div className="space-y-4">
        {data.courses.map((course, idx) => {
          const isCollapsed = collapsedCourses[course.code];
          return (
            <div
              key={course.code}
              className="border border-slate-200 bg-white shadow-2xs overflow-hidden"
            >
              <div
                onClick={() => toggleCourse(course.code)}
                className="p-4 bg-slate-50/80 hover:bg-slate-100/70 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div className="mt-0.5 sm:mt-0 text-slate-500">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-500">
                        {course.code}
                      </span>
                      <span className="text-[11px] px-2 py-0.2 bg-slate-200/70 text-slate-700 font-semibold">
                        Giai đoạn {course.round}
                      </span>
                    </div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900 break-words mt-0.5">
                      {course.name}
                    </h4>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                  <span className="text-xs font-mono font-bold text-slate-600">
                    {course.completed_topics} / {course.total_topics} bài đạt chuẩn
                  </span>
                  <div className="w-20 bg-slate-200 h-2 overflow-hidden">
                    <div
                      className="bg-emerald-600 h-full transition-all duration-300"
                      style={{ width: `${course.progress_percentage}%` }}
                    />
                  </div>
                </div>
              </div>

              {!isCollapsed && (
                <div className="divide-y divide-slate-100">
                  {course.topics.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400 italic text-center">
                      Chưa có chuyên đề đào tạo trong học phần này.
                    </div>
                  ) : (
                    course.topics.map((topic, tIdx) => (
                      <div
                        key={topic.code}
                        className="p-3.5 sm:px-5 hover:bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span className="text-xs font-mono text-slate-400 pt-0.5">
                            {idx + 1}.{tIdx + 1}
                          </span>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-slate-700">
                                {topic.code}
                              </span>
                              <span className="text-sm font-semibold text-slate-900 break-words">
                                {topic.name}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
                          {topic.is_mastered ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 font-bold text-xs gap-1.5 py-1 px-2.5 rounded-none">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Đạt chuẩn (Mức {topic.current_level}/5)</span>
                            </Badge>
                          ) : topic.is_in_progress ? (
                            <Badge className="bg-amber-50 text-amber-800 border-amber-200 font-bold text-xs gap-1.5 py-1 px-2.5 rounded-none">
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              <span>Cần cải thiện (Mức {topic.current_level}/5)</span>
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-slate-400 border-slate-200 text-xs font-normal py-1 px-2.5 rounded-none">
                              Chưa đánh giá
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
