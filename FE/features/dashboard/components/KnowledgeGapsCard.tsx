"use client";

import Link from "next/link";
import { AlertCircle, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";

export interface KnowledgeGapItem {
  id: string;
  topicCode: string;
  title: string;
  specialty: string;
  accuracyRate: number; // Tỉ lệ trả lời đúng (%)
  incorrectQuestions: number;
  totalQuestions: number;
  status: "Cần củng cố" | "Chưa đạt";
  lastAssessed: string;
}

const MOCK_KNOWLEDGE_GAPS: KnowledgeGapItem[] = [
  {
    id: "gap-1",
    topicCode: "CARDIO-02",
    title: "Phân tầng nguy cơ suy tim cấp & diễn giải BNP / NT-proBNP",
    specialty: "Nội Tim mạch",
    accuracyRate: 28,
    incorrectQuestions: 14,
    totalQuestions: 20,
    status: "Chưa đạt",
    lastAssessed: "Hôm qua",
  },
  {
    id: "gap-2",
    topicCode: "EMERG-01",
    title: "Phác đồ xử trí sốc phản vệ và liều dùng Adrenaline cấp cứu",
    specialty: "Cấp cứu - Hồi sức",
    accuracyRate: 40,
    incorrectQuestions: 9,
    totalQuestions: 15,
    status: "Chưa đạt",
    lastAssessed: "24/10/2026",
  },
  {
    id: "gap-3",
    topicCode: "RESP-04",
    title: "Diễn giải khí máu động mạch (ABG) & rối loạn toan kiềm hỗn hợp",
    specialty: "Nội Hô hấp",
    accuracyRate: 55,
    incorrectQuestions: 6,
    totalQuestions: 14,
    status: "Cần củng cố",
    lastAssessed: "22/10/2026",
  },
  {
    id: "gap-4",
    topicCode: "PHARM-03",
    title: "Hiệu chỉnh liều kháng sinh Aminoglycosid theo mức lọc cầu thận",
    specialty: "Dược lý lâm sàng",
    accuracyRate: 62,
    incorrectQuestions: 4,
    totalQuestions: 11,
    status: "Cần củng cố",
    lastAssessed: "19/10/2026",
  },
];

interface KnowledgeGapsCardProps {
  loading?: boolean;
}

export function KnowledgeGapsCard({ loading = false }: KnowledgeGapsCardProps) {
  return (
    <Card className="rounded-none border-slate-200 bg-white shadow-none h-full min-h-[480px] flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between py-4 px-5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <AlertCircle className="w-6 h-6 text-slate-800 shrink-0" />
          <div>
            <CardTitle className="text-base font-bold text-slate-900 tracking-normal">
              Lỗ hổng kiến thức hiện tại
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Chuyên đề có tỷ lệ trả lời đúng thấp cần tập trung ôn tập
            </p>
          </div>
        </div>
        <Link
          href="/advisor"
          className="text-xs text-blue-600 font-medium hover:underline"
        >
          Xem chi tiết
        </Link>
      </CardHeader>

      <CardContent className="flex-1 p-0 overflow-y-auto">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner size={32} />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {MOCK_KNOWLEDGE_GAPS.map((gap) => {
              const isDanger = gap.status === "Chưa đạt";

              return (
                <div
                  key={gap.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                        isDanger ? "bg-amber-500" : "bg-blue-400"
                      }`}
                    />
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs sm:text-sm font-medium text-slate-900 leading-snug truncate">
                        {gap.title}
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span className="font-mono text-slate-500">{gap.topicCode}</span>
                        <span>•</span>
                        <span>{gap.specialty}</span>
                        <span>•</span>
                        <span>Sai {gap.incorrectQuestions}/{gap.totalQuestions} câu</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="text-sm sm:text-base font-bold text-slate-900">
                        {gap.accuracyRate}%
                      </div>
                      <span
                        className={`text-[10px] font-medium uppercase tracking-wider ${
                          isDanger ? "text-amber-700" : "text-blue-700"
                        }`}
                      >
                        {gap.status}
                      </span>
                    </div>

                    <Link
                      href="/assessment"
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-100 transition-colors"
                      title="Ôn tập chuyên đề này"
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </Link>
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
