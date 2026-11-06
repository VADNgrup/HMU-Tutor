"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ArrowRight } from "lucide-react";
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
    <div className="flex flex-col sm:flex-row items-stretch rounded-2xl border border-slate-200/90 bg-white hover:border-blue-300 hover:shadow-xs transition-all overflow-hidden group">
      {/* Cột mã bên trái */}
      <div className="flex sm:flex-col items-center justify-center p-5 bg-slate-50 border-b sm:border-b-0 sm:border-r border-slate-100 sm:w-44 shrink-0 gap-1.5 text-center">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Mã bài thi
        </span>
        <h4 className="text-xl font-extrabold text-slate-900 tracking-tight">
          {test.code}
        </h4>
        <span className="text-xs font-semibold text-slate-500">
          {minutes} phút
        </span>
      </div>

      {/* Nội dung chính */}
      <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-blue-700 uppercase tracking-wide">
              {test.topic_name || "Nội khoa"}
            </span>
            <span className="text-slate-300">•</span>
            <span className="text-xs text-slate-400 font-mono">
              {test.topic_code}
            </span>
          </div>

          <h3 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-blue-900 transition-colors">
            {test.title}
          </h3>

          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed line-clamp-2">
            Bài kiểm tra lượng giá kiến thức lý thuyết lâm sàng chuyên khoa với ngân hàng câu hỏi chuẩn y khoa. Tự động chấm điểm và phản hồi kết quả chi tiết sau khi nộp bài.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="border border-slate-200 bg-slate-50 px-2.5 py-1 rounded-md font-medium text-slate-700">
              {test.questions_count || 10} câu hỏi
            </span>
            <span className="border border-slate-200 bg-slate-50 px-2.5 py-1 rounded-md font-medium text-slate-700">
              Thang điểm {test.total_max_score || 20}đ
            </span>
          </div>

          <Button
            onClick={handleStart}
            disabled={starting}
            className="h-9 px-5 rounded-xl bg-[#0A3268] hover:bg-blue-700 text-white font-semibold text-xs shadow-none cursor-pointer gap-1.5"
          >
            {starting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Đang mở đề...
              </>
            ) : (
              <>
                Bắt đầu làm bài
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
