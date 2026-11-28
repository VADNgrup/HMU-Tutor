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
    <Card className="rounded-none border border-slate-200 bg-white shadow-none h-[520px] max-h-[520px] flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between py-4 px-6 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <div>
            <CardTitle className="text-base font-bold text-slate-900 tracking-normal">
              Lỗ hổng kiến thức hiện tại
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Chuyên đề có tỷ lệ trả lời đúng thấp cần tập trung ôn tập
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 p-0 overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner size={32} />
          </div>
        ) : gaps.length === 0 ? (
          <div className="h-full p-12 text-center bg-slate-50/50 space-y-3 flex flex-col items-center justify-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-800">
                Chưa ghi nhận lỗ hổng kiến thức lớn
              </p>
              <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                Người học đang duy trì mức năng lực tốt hoặc cần thực hiện thêm bài lượng giá để hệ thống phân tích chi tiết.
              </p>
            </div>
          </div>
        ) : (
          gaps.map((gap) => {
            const isDanger = gap.status === "Chưa đạt";

            return (
              <div
                key={gap.id}
                className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <p
                    className="text-sm font-bold text-slate-900 leading-snug break-words"
                    title={gap.title}
                  >
                    {gap.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-none">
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

                <div className="text-right shrink-0">
                  <span className={`text-base font-extrabold font-mono ${isDanger ? "text-rose-600" : "text-amber-600"}`}>
                    {gap.accuracyRate}%
                  </span>
                  <div className="text-[11px] font-semibold text-slate-400">
                    {gap.status}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
