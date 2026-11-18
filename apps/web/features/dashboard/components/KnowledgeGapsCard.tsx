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
        <Link
          href="/co-van"
          className="text-xs text-blue-600 font-semibold hover:underline"
        >
          Xem chi tiết
        </Link>
      </CardHeader>

      <CardContent className="flex-1 p-4 overflow-y-auto">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner size={32} />
          </div>
        ) : (
          <div className="space-y-3">
            {MOCK_KNOWLEDGE_GAPS.map((gap) => {
              const isDanger = gap.status === "Chưa đạt";

              return (
                <div
                  key={gap.id}
                  className="p-4 rounded-xl border border-slate-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-md transition-all space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1 ${
                          isDanger ? "bg-rose-500 ring-4 ring-rose-50" : "bg-amber-500 ring-4 ring-amber-50"
                        }`}
                      />
                      <div className="space-y-1.5 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 leading-snug">
                          {gap.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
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
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider uppercase ${
                            isDanger
                              ? "bg-rose-50 text-rose-600 border border-rose-100"
                              : "bg-amber-50 text-amber-700 border border-amber-100"
                          }`}
                        >
                          {gap.status}
                        </span>
                      </div>

                      <Link
                        href="/danh-gia"
                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-50 rounded-lg border border-slate-200/80 transition-colors"
                        title="Ôn tập chuyên đề này"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>

                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isDanger
                          ? "bg-gradient-to-r from-rose-500 to-rose-400"
                          : "bg-gradient-to-r from-amber-500 to-amber-400"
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
