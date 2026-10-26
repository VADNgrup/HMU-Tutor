"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Activity, Clock, CheckCircle2 } from "lucide-react";
import { TheoryTestItem } from "../types/assessment.types";
import { startTheorySession } from "../services/assessment.api";

interface AssessmentTheoryCardProps {
  test: TheoryTestItem;
  index: number;
}

export function AssessmentTheoryCard({ test, index }: AssessmentTheoryCardProps) {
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
    <div className="rounded-2xl border border-slate-200/90 bg-white shadow-xs hover:shadow-md hover:border-teal-300 transition-all flex flex-col justify-between overflow-hidden group">
      <div>
        <div className="relative h-28 bg-gradient-to-r from-[#0C3263] via-[#0A4178] to-[#0D5C8A] p-3 flex flex-col justify-between overflow-hidden">
          <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
          
          <div className="flex items-center justify-between z-10">
            <span className="w-6 h-6 rounded-md bg-white/10 backdrop-blur-xs text-white text-xs font-bold flex items-center justify-center border border-white/20">
              {index + 1}
            </span>
          </div>

          <div className="relative w-full h-10 flex items-center justify-center my-auto opacity-75">
            <svg
              className="w-full h-8 text-teal-300 stroke-current fill-none"
              viewBox="0 0 300 40"
              preserveAspectRatio="none"
            >
              <path
                d="M0 20 L60 20 L75 20 L80 10 L85 30 L90 5 L95 35 L100 20 L110 20 L160 20 L170 20 L175 12 L180 28 L185 8 L190 32 L195 20 L300 20"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-teal-700 uppercase tracking-wide border border-teal-300 px-2 py-0.5 rounded-md">
              {test.topic_name || "Nội khoa"}
            </span>
            <span className="text-xs text-slate-400 font-mono font-medium">
              {test.code}
            </span>
          </div>

          <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-900 transition-colors line-clamp-2 min-h-[44px]">
            {test.title}
          </h3>

          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 font-medium">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>{minutes} phút</span>
              </div>
              <span className="text-slate-300">•</span>
              <div className="flex items-center gap-1.5 font-medium">
                <span>{test.questions_count || 20} câu hỏi</span>
              </div>
            </div>
            <span className="text-amber-700 font-semibold px-2 py-0.5 rounded-md text-[11px] border border-amber-300">
              Nâng cao
            </span>
          </div>
        </div>
      </div>

      <div className="p-4 pt-0">
        <button
          onClick={handleStart}
          disabled={starting}
          className="w-full py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs group-hover:border-blue-400"
        >
          {starting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Đang chuẩn bị đề...</span>
            </>
          ) : (
            <span>Bắt đầu làm bài</span>
          )}
        </button>
      </div>
    </div>
  );
}
