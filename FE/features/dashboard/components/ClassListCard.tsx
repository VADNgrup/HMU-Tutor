import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";
import { ClassItem } from "../types/dashboard.types";

interface ClassListCardProps {
  classes: ClassItem[];
  loading: boolean;
}

export function ClassListCard({ classes, loading }: ClassListCardProps) {
  return (
    <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs h-full flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-lg font-bold text-slate-900">
          Lớp học tham gia
        </CardTitle>
        <span className="text-xs text-slate-400 font-medium">{classes.length} lớp</span>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Spinner text="Đang tải danh sách lớp..." />
        ) : classes.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Hiện bạn chưa được gán vào lớp học nào.
          </div>
        ) : (
          <div className="space-y-2.5">
            {classes.map((cls) => (
              <div
                key={cls.id}
                className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-800">{cls.name}</span>
                  {cls.is_active ? (
                    <span className="text-xs font-medium text-blue-600">
                      Đang mở
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-slate-400">
                      Đã đóng
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Niên khóa: {cls.academic_year || "2025 - 2026"}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
