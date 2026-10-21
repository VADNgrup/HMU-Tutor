import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { User } from "@/types/user";

interface WelcomeBannerProps {
  user: User | null;
}

const roleLabelMap: Record<string, string> = {
  SYSTEM_ADMIN: "Quản trị viên",
  TEACHER: "Giảng viên",
  RESIDENT: "Bác sĩ Nội trú",
  STUDENT: "Sinh viên",
};

export function WelcomeBanner({ user }: WelcomeBannerProps) {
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
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0A3268] to-[#1554A8] p-6 sm:p-8 text-white shadow-sm">
      <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5 min-w-0">
          <Avatar className="h-16 w-16 sm:h-18 sm:w-18 shrink-0 border-2 border-white/40 shadow-inner">
            {user?.avatar_url && (
              <AvatarImage src={user.avatar_url} alt={displayName} />
            )}
            <AvatarFallback className="bg-white/20 text-white font-bold text-lg sm:text-xl">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight">
                Xin chào, {displayName}
              </h1>
              <Badge className="bg-white/20 text-white border-0 text-xs font-normal whitespace-nowrap">
                {displayRole}
              </Badge>
            </div>
            <p className="text-sm text-slate-200">
              Email: {user?.email}{" "}
              {user?.specialty_code && `• Chuyên khoa: ${user.specialty_code}`}
            </p>
            <p className="text-xs text-slate-300">
              Chúc bạn có một buổi học tập và rèn luyện lâm sàng hiệu quả hôm nay!
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto shrink-0">
          <Link
            href="/osce"
            className="inline-flex items-center justify-center bg-white text-blue-900 font-semibold hover:bg-slate-100 shadow-none h-10 sm:h-11 px-4 sm:px-5 rounded-xl transition-colors whitespace-nowrap text-sm"
          >
            Vào thi OSCE ngay
          </Link>
          <Link
            href="/assessment"
            className="inline-flex items-center justify-center border border-white/30 bg-white/10 text-white hover:bg-white/20 shadow-none h-10 sm:h-11 px-4 sm:px-5 rounded-xl transition-colors font-medium text-sm whitespace-nowrap"
          >
            Luyện trắc nghiệm
          </Link>
        </div>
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
