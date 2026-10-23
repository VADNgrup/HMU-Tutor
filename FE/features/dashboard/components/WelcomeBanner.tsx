import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { User } from "@/types/user";
import { ClassItem } from "../types/dashboard.types";

interface WelcomeBannerProps {
  user: User | null;
  classes: ClassItem[];
  loadingClasses?: boolean;
}

const roleLabelMap: Record<string, string> = {
  SYSTEM_ADMIN: "Quản trị viên",
  TEACHER: "Giảng viên",
  RESIDENT: "Bác sĩ Nội trú",
  STUDENT: "Sinh viên",
};

export function WelcomeBanner({ user, classes, loadingClasses }: WelcomeBannerProps) {
  const displayName = user?.full_name || "Bác sĩ / Sinh viên";
  const displayRole = user?.role ? roleLabelMap[user.role] || user.role : "Học viên";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  return (
    <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#0A3268] to-[#1554A8] p-5 sm:p-6 text-white shadow-xs space-y-4">
      <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 min-w-0">
          <Avatar className="h-14 w-14 sm:h-16 sm:w-16 shrink-0 border border-white/30 shadow-xs">
            {user?.avatar_url && (
              <AvatarImage src={user.avatar_url} alt={displayName} />
            )}
            <AvatarFallback className="bg-white/20 text-white font-bold text-base sm:text-lg">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Xin chào, {displayName}
              </h1>
              <span className="bg-white/15 text-white border-0 text-xs font-normal whitespace-nowrap rounded px-2 py-0.5">
                {displayRole}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-blue-100">
              Email: {user?.email}{" "}
              {user?.specialty_code && `• Chuyên khoa: ${user.specialty_code}`}
            </p>
            <p className="text-xs text-blue-200">
              Chúc bạn có một buổi học tập và rèn luyện lâm sàng hiệu quả hôm nay!
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0">
          <Link
            href="/osce"
            className="inline-flex items-center justify-center bg-white text-blue-900 font-semibold hover:bg-slate-100 shadow-none h-9 sm:h-10 px-4 rounded-lg transition-colors whitespace-nowrap text-xs sm:text-sm"
          >
            Ôn tập OSCE ngay
          </Link>
          <Link
            href="/assessment"
            className="inline-flex items-center justify-center border border-white/30 bg-white/10 text-white hover:bg-white/20 shadow-none h-9 sm:h-10 px-4 rounded-lg transition-colors font-medium text-xs sm:text-sm whitespace-nowrap"
          >
            Đánh giá & Ôn luyện
          </Link>
        </div>
      </div>

      <div className="relative z-10 pt-3 border-t border-white/15 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-blue-100">
        <span className="font-semibold text-white shrink-0">
          Lớp học tham gia ({classes.length}):
        </span>

        {loadingClasses ? (
          <span className="text-blue-200 text-xs">Đang tải...</span>
        ) : classes.length === 0 ? (
          <span className="text-blue-200/80 italic text-xs">Chưa được gán vào lớp</span>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {classes.map((cls) => (
              <span
                key={cls.id}
                className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/15 border border-white/15 px-2.5 py-0.5 rounded text-xs text-white transition-colors"
              >
                <span>{cls.name}</span>
                {cls.academic_year && (
                  <span className="text-[11px] text-blue-200/90 font-mono">
                    ({cls.academic_year})
                  </span>
                )}
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    cls.is_active ? "bg-emerald-400" : "bg-slate-400"
                  }`}
                  title={cls.is_active ? "Đang mở" : "Đã đóng"}
                />
              </span>
            ))}
          </div>
        )}
      </div>

      <svg
        className="pointer-events-none absolute -bottom-10 -right-10 h-72 w-72 text-white/5"
        viewBox="0 0 200 200"
        fill="currentColor"
      >
        <circle cx="100" cy="100" r="80" />
        <circle cx="100" cy="100" r="50" />
        <circle cx="100" cy="100" r="20" />
      </svg>
    </div>
  );
}
