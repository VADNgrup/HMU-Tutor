import Link from "next/link";
import Image from "next/image";
import { History } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";
import { TheoryTestSession } from "../types/dashboard.types";

interface RecentTestSessionsCardProps {
  sessions: TheoryTestSession[];
  loading: boolean;
}

export function RecentTestSessionsCard({ sessions, loading }: RecentTestSessionsCardProps) {
  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-none h-full min-h-[480px] flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between py-4 px-5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <History className="w-6 h-6 text-slate-800 shrink-0" />
          <div>
            <CardTitle className="text-base font-bold text-slate-900 tracking-normal">
              Lịch sử thi
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Kết quả các bài thi lý thuyết gần nhất
            </p>
          </div>
        </div>
        <Link
          href="/assessment"
          className="text-xs text-blue-600 font-medium hover:underline"
        >
          Xem tất cả
        </Link>
      </CardHeader>

      <CardContent className={`flex-1 ${sessions.length === 0 ? "p-5 flex flex-col justify-center" : "p-0 overflow-y-auto"}`}>
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner size={32} />
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-8 text-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 space-y-3 h-full flex flex-col items-center justify-center">
            <Image
              src="/empty-history.png"
              alt="Chưa có lịch sử"
              width={160}
              height={160}
              className="object-contain opacity-90 mx-auto"
            />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                Chưa có lịch sử làm bài thi
              </p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                Các kết quả bài kiểm tra lý thuyết và đánh giá năng lực lâm sàng sẽ được lưu tại đây.
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sessions.map((s) => {
              const dateStr = s.submitted_at || s.started_at;
              const formattedDate = dateStr
                ? new Date(dateStr).toLocaleDateString("vi-VN", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Gần đây";

              const score =
                s.total_score !== null && s.total_score !== undefined
                  ? s.total_score
                  : s.mcq_score !== null && s.mcq_score !== undefined
                  ? s.mcq_score
                  : 0;

              const maxScore = s.total_max_score || 20;

              return (
                <div
                  key={s.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0 mt-1.5" />
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs sm:text-sm text-slate-800 truncate">
                        {s.test_snapshot?.title || "Bài kiểm tra đánh giá năng lực"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Nộp: {formattedDate}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-base sm:text-lg font-bold text-blue-700">
                      {score}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-slate-500">
                      /{maxScore}đ
                    </span>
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
