"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TheoryTestItem } from "../types/assessment.types";
import { startTheorySession } from "../services/assessment.api";

interface AssessmentCardProps {
  test: TheoryTestItem;
}

export function AssessmentCard({ test }: AssessmentCardProps) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);

  const handleStart = async () => {
    setStarting(true);
    try {
      const session = await startTheorySession(test.id);
      router.push(`/assessment/${session.id}`);
    } catch {
      router.push(`/assessment/${test.id}`);
    } finally {
      setStarting(false);
    }
  };

  const minutes = test.time_limit_seconds
    ? Math.round(test.time_limit_seconds / 60)
    : 30;

  return (
    <div className="flex flex-col md:flex-row items-stretch rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs hover:border-slate-300 transition-all gap-6">
      <div className="flex md:flex-col items-center justify-center p-5 rounded-xl bg-slate-50 text-slate-800 md:w-48 shrink-0 gap-2 border border-slate-100">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Mã đề thi
        </span>
        <h4 className="text-xl font-bold text-slate-900 leading-tight">
          {test.code}
        </h4>
        <span className="inline-block mt-1 text-xs text-slate-500 font-medium">
          Thời gian: {minutes} phút
        </span>
      </div>

      <div className="flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {test.topic_name || "Chuyên khoa Y học"}
          </span>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight">
            {test.title}
          </h3>
          <p className="text-sm text-slate-500 leading-relaxed">
            Đánh giá năng lực lâm sàng và kiến thức lý thuyết chuyên khoa thông qua ngân hàng câu hỏi chuẩn y khoa. Tự động chấm điểm và phản hồi kết quả tức thì.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-md font-medium">
            {test.questions_count || 10} câu hỏi
          </span>
          <span className="bg-slate-100 text-slate-700 px-3 py-1 rounded-md font-medium">
            Thang điểm {test.total_max_score || 10} đ
          </span>
          <span className="text-slate-400">
            Mã chuyên đề: <span className="font-mono text-slate-600">{test.topic_code}</span>
          </span>
        </div>

        <div className="flex items-center justify-end pt-3 border-t border-slate-100">
          <Button
            onClick={handleStart}
            disabled={starting}
            className="h-10 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-none cursor-pointer gap-2"
          >
            {starting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang chuẩn bị đề thi...
              </>
            ) : (
              "Bắt đầu làm bài"
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
