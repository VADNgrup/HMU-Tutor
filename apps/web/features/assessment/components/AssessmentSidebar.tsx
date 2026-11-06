"use client";

import { Award, TrendingUp, Sparkles, UserCheck } from "lucide-react";

export function AssessmentSidebar() {
  const leaderboard = [
    { rank: 1, name: "BSNT. Hoàng Long", specialty: "Nội Tim mạch", cases: 337, badge: "🥇" },
    { rank: 2, name: "BS. Thu Trang", specialty: "Hô hấp", cases: 84, badge: "🥈" },
    { rank: 3, name: "BS. Minh Quân", specialty: "Cấp cứu", cases: 50, badge: "🥉" },
    { rank: 4, name: "BS. Tuấn Vũ", specialty: "Nội tiết", cases: 42, badge: "4" },
  ];

  const recommendations = [
    {
      title: "Ôn tập Lý thuyết: Nội Tim Mạch",
      desc: "Xử trí suy tim cấp phân tầng Killip I-IV",
      time: "20 phút",
      type: "MCQ",
    },
    {
      title: "Ca bệnh Mini-CEX: Viêm phổi thùy",
      desc: "Luyện kỹ năng gõ và nghe ran nổ phế trường",
      time: "30 phút",
      type: "Lâm sàng",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Card 1: Bảng xếp hạng chạy trạm */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900">Bảng xếp hạng ôn luyện</h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">Tuần này</span>
        </div>

        {/* Top 3 Avatars Visual */}
        <div className="flex items-end justify-center gap-3 pt-2 pb-4 border-b border-slate-100">
          {/* Top 2 */}
          <div className="flex flex-col items-center gap-1">
            <span className="text-xs">🥈</span>
            <div className="w-11 h-11 rounded-full bg-slate-100 border-2 border-slate-300 flex items-center justify-center font-bold text-xs text-slate-700">
              TT
            </div>
            <p className="text-[11px] font-semibold text-slate-700 truncate max-w-[70px]">Trang</p>
            <span className="text-[10px] text-slate-400 font-mono">84 ca</span>
          </div>

          {/* Top 1 */}
          <div className="flex flex-col items-center gap-1 -mt-2">
            <span className="text-base">👑</span>
            <div className="w-14 h-14 rounded-full bg-amber-50 border-2 border-amber-400 flex items-center justify-center font-bold text-sm text-amber-900 shadow-xs">
              HL
            </div>
            <p className="text-xs font-bold text-slate-900 truncate max-w-[80px]">Hoàng Long</p>
            <span className="text-[11px] font-bold text-amber-600 font-mono">337 ca</span>
          </div>

          {/* Top 3 */}
          <div className="flex flex-col items-center gap-1">
            <span className="text-xs">🥉</span>
            <div className="w-11 h-11 rounded-full bg-slate-100 border-2 border-amber-600/40 flex items-center justify-center font-bold text-xs text-slate-700">
              MQ
            </div>
            <p className="text-[11px] font-semibold text-slate-700 truncate max-w-[70px]">Quân</p>
            <span className="text-[10px] text-slate-400 font-mono">50 ca</span>
          </div>
        </div>

        <div className="space-y-2">
          {leaderboard.map((u) => (
            <div
              key={u.rank}
              className="flex items-center justify-between p-2 rounded-xl hover:bg-slate-50 transition-colors text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-5 text-center font-bold text-slate-400">{u.badge}</span>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800 truncate">{u.name}</p>
                  <p className="text-[10px] text-slate-400">{u.specialty}</p>
                </div>
              </div>
              <span className="font-mono font-bold text-slate-700 shrink-0">{u.cases} ca</span>
            </div>
          ))}
        </div>
      </div>

      {/* Card 2: Khuyến nghị tuần này */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <Sparkles className="w-4 h-4 text-teal-600" />
          <h3 className="text-sm font-bold text-slate-900">Khuyến nghị tuần này</h3>
        </div>

        <div className="space-y-3">
          {recommendations.map((item, idx) => (
            <div
              key={idx}
              className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 space-y-1.5 transition-colors"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-teal-700">{item.type}</span>
                <span className="text-slate-400">{item.time}</span>
              </div>
              <p className="text-xs font-bold text-slate-800 leading-snug">{item.title}</p>
              <p className="text-[11px] text-slate-500 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
