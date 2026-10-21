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
    <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="text-lg font-bold text-slate-900">
            Lịch sử thi gần đây
          </CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Kết quả các bài thi lý thuyết và đánh giá năng lực y khoa đã thực hiện
          </p>
        </div>
        <Link
          href="/assessment"
          className="text-xs text-blue-600 font-medium hover:underline"
        >
          Xem tất cả
        </Link>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Spinner text="Đang tải lịch sử thi..." />
        ) : sessions.length === 0 ? (
          <div className="py-8 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 space-y-1">
            <p className="text-sm font-medium text-slate-700">Chưa có lịch sử làm bài thi nào</p>
            <p className="text-xs text-slate-400">
              Hãy tham gia các bài kiểm tra đánh giá để ghi nhận tiến độ rèn luyện.
            </p>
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
                : "Hôm nay";

              const title = s.test_snapshot?.title || "Bài thi lý thuyết";
              const score = s.total_score !== null && s.total_score !== undefined
                ? s.total_score
                : s.mcq_score;

              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between py-3.5 px-2 hover:bg-slate-50/80 rounded-xl transition-colors text-xs"
                >
                  <div className="space-y-1 min-w-0 pr-4">
                    <p className="font-semibold text-slate-900 text-sm truncate">
                      {title}
                    </p>
                    <div className="flex items-center gap-3 text-slate-400 text-xs">
                      <span>Thời gian nộp: {formattedDate}</span>
                      {s.test_snapshot?.time_limit_seconds && (
                        <>
                          <span>•</span>
                          <span>{Math.round(s.test_snapshot.time_limit_seconds / 60)} phút</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {score !== null && score !== undefined ? (
                      <div className="flex items-baseline justify-end gap-1">
                        <span className="font-bold text-blue-700 text-base">
                          {score}
                        </span>
                        <span className="text-xs font-normal text-slate-400">
                          / {s.total_max_score} đ
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs font-medium text-amber-600 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200/50">
                        Đang chấm điểm
                      </span>
                    )}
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
