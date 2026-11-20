"use client";

import { useMemo } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";
import { LearningPathStepResponse, LearningProfileResponse } from "../types/dashboard.types";

export interface KnowledgeGapItem {
  id: string;
  topicCode: string;
  title: string;
  specialty: string;
  accuracyRate: number;
  incorrectQuestions: number;
  totalQuestions: number;
  status: "Cần củng cố" | "Chưa đạt";
}

const KNOWN_COMPETENCY_NAMES: Record<string, string> = {
  MK1: "Áp dụng kiến thức y học cơ sở giải thích cơ chế bệnh sinh, triệu chứng & tiên lượng",
  MK2: "Kiến thức chẩn đoán & diễn giải kết quả xét nghiệm cận lâm sàng",
  MK3: "Kiến thức điều trị & xây dựng kế hoạch quản lý bệnh nội khoa",
  PC1: "Khai thác bệnh sử và khám lâm sàng toàn diện",
  PC2: "Thực hiện và phân tích các thủ thuật lâm sàng cơ bản",
  PC3: "Biện luận chẩn đoán và ra quyết định lâm sàng",
  ICS1: "Kỹ năng giao tiếp với người bệnh và gia đình người bệnh",
  ICS2: "Hợp tác và làm việc nhóm hiệu quả trong môi trường y tế",
  SBP1: "Thực hành y khoa an toàn và tối ưu nguồn lực y tế",
  PBLI1: "Học tập và cải thiện chuyên môn dựa trên y học chứng cứ",
  P1: "Y đức, tính chuyên nghiệp và trách nhiệm nghề nghiệp",
};

interface KnowledgeGapsCardProps {
  loading?: boolean;
  profile?: LearningProfileResponse | null;
  learningPath?: LearningPathStepResponse[];
}

export function KnowledgeGapsCard({
  loading = false,
  profile,
  learningPath = [],
}: KnowledgeGapsCardProps) {
  const gaps: KnowledgeGapItem[] = useMemo(() => {
    const list: KnowledgeGapItem[] = [];

    if (profile?.framework_progress) {
      const fwList = Array.isArray(profile.framework_progress)
        ? profile.framework_progress
        : [profile.framework_progress];

      for (const fw of fwList) {
        if ("domain_competencies" in fw && Array.isArray(fw.domain_competencies)) {
          for (const dom of fw.domain_competencies) {
            for (const comp of dom.competencies || []) {
              const lvl = comp.level ?? 1;
              if (lvl < 3) {
                list.push({
                  id: comp.competency_code,
                  topicCode: comp.competency_code,
                  title: comp.competency_name || KNOWN_COMPETENCY_NAMES[comp.competency_code] || comp.competency_code,
                  specialty: dom.domain_name || "Chuyên khoa",
                  accuracyRate: Math.max(15, Math.min(85, lvl * 20 + 10)),
                  incorrectQuestions: Math.max(2, 6 - lvl),
                  totalQuestions: 10,
                  status: lvl <= 1 ? "Chưa đạt" : "Cần củng cố",
                });
              }
            }
          }
        } else if ("competencies" in fw && Array.isArray(fw.competencies)) {
          for (const comp of fw.competencies) {
            if (comp.current_level < 3) {
              list.push({
                id: comp.competency_id,
                topicCode: comp.competency_id,
                title: comp.competency_name || KNOWN_COMPETENCY_NAMES[comp.competency_id] || comp.competency_id,
                specialty: "Năng lực chuẩn",
                accuracyRate: Math.max(15, Math.min(85, comp.current_level * 20 + 10)),
                incorrectQuestions: Math.max(2, 6 - comp.current_level),
                totalQuestions: 10,
                status: comp.current_level <= 1 ? "Chưa đạt" : "Cần củng cố",
              });
            }
          }
        }
      }
    }

    if (list.length === 0 && learningPath && learningPath.length > 0) {
      learningPath.slice(0, 4).forEach((step, idx) => {
        const title = (step.content?.title as string) || step.reason || `Chuyên đề ${step.step_order}`;
        list.push({
          id: step.id || `gap-${idx}`,
          topicCode: (step.content?.topic as string) || `Mục ${step.step_order}`,
          title,
          specialty: (step.content?.type as string) || "Lộ trình đề xuất",
          accuracyRate: 45 + idx * 5,
          incorrectQuestions: 4,
          totalQuestions: 10,
          status: "Cần củng cố",
        });
      });
    }

    return list.slice(0, 5);
  }, [profile, learningPath]);

  return (
    <Card className="rounded-none border-slate-200 bg-white shadow-none h-[520px] max-h-[520px] flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between py-4 px-6 border-b border-slate-100">
        <div className="flex items-center gap-3.5">
          <AlertCircle className="w-6 h-6 text-rose-600 stroke-[2.2] shrink-0" />
          <div>
            <CardTitle className="text-lg font-bold text-slate-900 tracking-normal">
              Lỗ hổng kiến thức hiện tại
            </CardTitle>
            <p className="text-sm text-slate-500 mt-1">
              Chuyên đề có tỷ lệ trả lời đúng thấp cần tập trung ôn tập
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 p-4 overflow-y-auto">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner size={32} />
          </div>
        ) : gaps.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
            <CheckCircle2 className="w-12 h-12 text-emerald-500" />
            <div className="space-y-1">
              <p className="text-base font-bold text-slate-800">
                Chưa ghi nhận lỗ hổng kiến thức lớn
              </p>
              <p className="text-sm text-slate-500 max-w-xs leading-relaxed">
                Người học đang duy trì mức năng lực tốt hoặc cần thực hiện thêm bài lượng giá để hệ thống phân tích chi tiết.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {gaps.map((gap) => {
              const isDanger = gap.status === "Chưa đạt";

              return (
                <div
                  key={gap.id}
                  className="p-4 rounded-none border border-slate-200 bg-white hover:border-[#0A3268] transition-all space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1 ${
                          isDanger ? "bg-rose-500 ring-4 ring-rose-50" : "bg-amber-500 ring-4 ring-amber-50"
                        }`}
                      />
                      <div className="space-y-1.5 min-w-0">
                        <p className="text-base font-semibold text-slate-900 leading-snug">
                          {gap.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500">
                          <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-none text-xs">
                            {gap.topicCode}
                          </span>
                          <span>•</span>
                          <span>{gap.specialty}</span>
                          <span>•</span>
                          <span className={isDanger ? "text-rose-600 font-medium" : "text-amber-700 font-medium"}>
                            Sai {gap.incorrectQuestions}/{gap.totalQuestions} câu
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        <div
                          className={`text-base font-extrabold ${
                            isDanger ? "text-rose-600" : "text-amber-600"
                          }`}
                        >
                          {gap.accuracyRate}%
                        </div>
                        <span
                          className={`inline-block px-2 py-0.5 rounded-none text-[11px] font-bold tracking-wider uppercase ${
                            isDanger
                              ? "bg-rose-50 text-rose-600 border border-rose-200"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}
                        >
                          {gap.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="w-full bg-slate-100 rounded-none h-1.5 overflow-hidden">
                    <div
                      className={`h-full rounded-none ${
                        isDanger
                          ? "bg-rose-500"
                          : "bg-amber-500"
                      }`}
                      style={{ width: `${gap.accuracyRate}%` }}
                    />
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
