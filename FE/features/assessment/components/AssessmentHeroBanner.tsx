"use client";

import { Flame, Target, Award, Stethoscope } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

interface AssessmentHeroBannerProps {
  completedCount: number;
  averageScore?: number | string | null;
}

export function AssessmentHeroBanner({ completedCount, averageScore }: AssessmentHeroBannerProps) {
  const { user } = useAuth();
  const userName = user?.full_name ? user.full_name : "Bác sĩ tương lai";
  const numScore = averageScore ? Number(averageScore) : 0;

  return (
    <div className="relative rounded-2xl bg-gradient-to-r from-[#0C3263] via-[#0B4079] to-[#00897B] text-white p-6 sm:p-7 shadow-xs overflow-hidden">
      {/* Background patterns */}
      <div className="pointer-events-none absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1.5px,transparent_1.5px)] [background-size:16px_16px]" />
      
      {/* Decorative ECG Line & Glow */}
      <div className="pointer-events-none absolute -right-12 -bottom-16 w-80 h-80 rounded-full bg-teal-400/10 blur-3xl" />
      <div className="pointer-events-none absolute right-12 top-1/2 -translate-y-1/2 hidden xl:block opacity-20">
        <svg width="340" height="120" viewBox="0 0 340 120" fill="none" stroke="currentColor">
          <path
            d="M0 60 L70 60 L85 60 L95 20 L105 100 L115 10 L125 110 L135 60 L145 60 L200 60 L210 60 L220 30 L230 90 L240 60 L340 60"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div className="relative z-10 max-w-3xl space-y-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight">
            Chào {userName}! 🩺
          </h1>
          <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed max-w-xl">
            Sẵn sàng chinh phục ca lâm sàng tiếp theo và hoàn thiện kỹ năng chẩn đoán chuẩn Bộ Y Tế.
          </p>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-lg pt-1">
          {/* Stat 1 */}
          <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-3 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs text-teal-200 font-semibold">
              <Target className="w-3.5 h-3.5" />
              <span>Độ chính xác</span>
            </div>
            <p className="text-lg sm:text-2xl font-extrabold tracking-tight">
              {numScore > 0 ? `${Math.round((numScore / 20) * 100)}%` : "85%"}
            </p>
          </div>

          {/* Stat 2 */}
          <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-3 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs text-blue-200 font-semibold">
              <Award className="w-3.5 h-3.5" />
              <span>Đã hoàn thành</span>
            </div>
            <p className="text-lg sm:text-2xl font-extrabold tracking-tight">
              {completedCount > 0 ? `${completedCount} ca` : "18 ca"}
            </p>
          </div>

          {/* Stat 3 */}
          <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/15 p-3 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs text-amber-200 font-semibold">
              <Flame className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span>Streak</span>
            </div>
            <p className="text-lg sm:text-2xl font-extrabold tracking-tight">
              7 ngày
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
