import { History, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";
import { TheoryTestSession } from "../types/dashboard.types";

interface RecentTestSessionsCardProps {
  sessions: TheoryTestSession[];
  loading: boolean;
}

export function RecentTestSessionsCard({ sessions, loading }: RecentTestSessionsCardProps) {
  return (
    <Card className="rounded-none border-slate-200 bg-white shadow-none h-[520px] max-h-[520px] flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between py-4 px-6 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <History className="w-6 h-6 text-[#0A3268] shrink-0" />
          <div>
            <CardTitle className="text-lg font-bold text-slate-900 tracking-normal">
              Lịch sử làm bài gần nhất
            </CardTitle>
            <p className="text-sm text-slate-500 mt-0.5">
              Kết quả các bài thi lý thuyết và đánh giá năng lực gần đây
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex-1 p-0 overflow-y-auto">
        {loading ? (
          <div className="flex flex-1 items-center justify-center py-16">
            <Spinner size={32} />
          </div>
        ) : sessions.length === 0 ? (
          <div className="h-full p-12 text-center bg-slate-50/50 space-y-3 flex flex-col items-center justify-center">
            <FileText className="w-12 h-12 text-slate-300" />
            <div className="space-y-1">
              <p className="text-base font-bold text-slate-800">
                Chưa có lịch sử làm bài thi
              </p>
              <p className="text-sm text-slate-400 max-w-sm mx-auto leading-relaxed">
                Các kết quả bài kiểm tra lý thuyết và đánh giá năng lực lâm sàng sẽ được lưu tại đây sau khi hoàn thành.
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
                  className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-none bg-[#0A3268] shrink-0" />
                    <div className="space-y-1 min-w-0">
                      <p className="text-base font-semibold text-slate-900 truncate">
                        {s.test_snapshot?.title || "Bài kiểm tra đánh giá năng lực"}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        {s.test_snapshot?.topic_name && (
                          <>
                            <span className="font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded-none">
                              {s.test_snapshot.topic_name}
                            </span>
                            <span>•</span>
                          </>
                        )}
                        <span>Nộp bài: {formattedDate}</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-lg font-extrabold text-[#0A3268]">
                      {score}
                    </span>
                    <span className="text-sm font-semibold text-slate-500">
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
