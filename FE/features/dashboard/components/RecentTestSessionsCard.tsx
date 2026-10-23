import Link from "next/link";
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
        <div>
          <CardTitle className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Lịch sử khảo thí
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Kết quả các bài thi lý thuyết gần nhất
          </p>
        </div>
        <Link
          href="/assessment"
          className="text-xs text-blue-600 font-medium hover:underline"
        >
          Xem tất cả
        </Link>
      </CardHeader>

      <CardContent className="flex-1 p-0 overflow-y-auto">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner size={32} />
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs h-full flex flex-col items-center justify-center">
            Chưa ghi nhận lịch sử bài thi nào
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
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                      {s.test_snapshot?.title || "Bài kiểm tra đánh giá năng lực"}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Nộp: {formattedDate}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-sm font-bold text-slate-900">
                      {score}
                    </span>
                    <span className="text-xs text-slate-400">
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
