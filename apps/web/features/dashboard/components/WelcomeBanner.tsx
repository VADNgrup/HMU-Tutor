import Link from "next/link";
import { PlayCircle, ArrowRight, GraduationCap } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { User } from "@/types/user";
import { ClassItem } from "../types/dashboard.types";

interface WelcomeBannerProps {
  user: User | null;
  classes: ClassItem[];
  loadingClasses?: boolean;
}

export function WelcomeBanner({ user, classes, loadingClasses }: WelcomeBannerProps) {
  const displayName = user?.full_name || "Bác sĩ / Sinh viên";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  return (
    <div className="relative overflow-hidden rounded-none border border-slate-200/90 bg-gradient-to-r from-[#07183D] via-[#0D387B] to-[#1D63D8] p-5 sm:p-6 text-white shadow-xs space-y-4">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.4) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-radial-[at_top_right] from-blue-300/15 via-transparent to-transparent" />

      <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 min-w-0">
          <div className="relative shrink-0">
            <Avatar className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border border-white/25 bg-gradient-to-br from-indigo-500 to-purple-600 shadow-md">
              {user?.avatar_url && (
                <AvatarImage src={user.avatar_url} alt={displayName} className="rounded-2xl" />
              )}
              <AvatarFallback className="bg-transparent text-white font-bold text-base sm:text-lg rounded-2xl">
                {initials}
              </AvatarFallback>
            </Avatar>
            <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-400 ring-2 ring-[#07183D]" />
          </div>

          <div className="space-y-1 min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Xin chào, {displayName}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/90 flex flex-wrap items-center gap-2">
              <span>Email: {user?.email}</span>
              {user?.specialty_code && (
                <>
                  <span className="text-blue-300/60">•</span>
                  <span>Chuyên khoa: {user.specialty_code}</span>
                </>
              )}
              <span className="text-blue-300/60 hidden sm:inline">•</span>
              <span className="text-blue-200/90">Chúc bạn có một buổi học tập và rèn luyện lâm sàng hiệu quả hôm nay!</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto shrink-0">
          <Link
            href="/danh-gia"
            className="inline-flex items-center justify-center gap-2 bg-white text-[#0D387B] font-semibold hover:bg-blue-50 shadow-md hover:shadow-lg h-10 px-5 rounded-xl transition-all whitespace-nowrap text-xs sm:text-sm group"
          >
            <PlayCircle className="w-4 h-4 text-[#1D63D8]" />
            <span>Đánh giá & Ôn luyện</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#1D63D8] transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>

      <div className="relative z-10 pt-3 border-t border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-blue-100">
        <span className="inline-flex items-center gap-1.5 font-medium text-white/95 shrink-0">
          <GraduationCap className="w-4 h-4 text-blue-200" />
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
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-white backdrop-blur-xs transition-colors hover:bg-white/15"
              >
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    cls.is_active ? "bg-emerald-400" : "bg-slate-400"
                  }`}
                  title={cls.is_active ? "Đang mở" : "Đã đóng"}
                />
                <span>{cls.name}</span>
                {cls.academic_year && (
                  <span className="text-[11px] text-blue-200/90 font-mono">
                    ({cls.academic_year})
                  </span>
                )}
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
