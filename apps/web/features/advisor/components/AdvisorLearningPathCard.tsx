"use client";

import Link from "next/link";
import { ArrowUpRight, Compass, Clock } from "lucide-react";

export interface LearningPathItem {
  id: string;
  stepOrder: number;
  title: string;
  specialty: string;
  competencyTarget: string;
  estimatedHours: string;
  status: "IN_PROGRESS" | "RECOMMENDED";
  description: string;
  actionUrl: string;
}

const MOCK_LEARNING_PATH: LearningPathItem[] = [
  {
    id: "step-1",
    stepOrder: 1,
    title: "Phân tích khí máu động mạch (ABG) & Rối loạn toan kiềm hỗn hợp",
    specialty: "Nội Hô hấp",
    competencyTarget: "Tư duy chẩn đoán (Cần can thiệp)",
    estimatedHours: "45 phút",
    status: "IN_PROGRESS",
    description: "Khắc phục lỗ hổng tính Anion Gap và nhận diện toan chuyển hóa qua ca bệnh mô phỏng.",
    actionUrl: "/assessment",
  },
  {
    id: "step-2",
    stepOrder: 2,
    title: "Phác đồ hồi sức sốc phản vệ và liều dùng Adrenaline theo lứa tuổi",
    specialty: "Cấp cứu - Hồi sức",
    competencyTarget: "Kỹ năng lâm sàng & Ra quyết định",
    estimatedHours: "30 phút",
    status: "RECOMMENDED",
    description: "Thực hành phản xạ cấp cứu trạm OSCE 5 phút theo phác đồ Thông tư 51/2017/TT-BYT.",
    actionUrl: "/osce",
  },
];

export function AdvisorLearningPathCard() {
  return (
    <div className="p-5 rounded-none border border-slate-200 bg-white shadow-xs space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <Compass className="w-5 h-5 text-[#0A3268]" />
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            Lộ trình học tập đề xuất
          </h3>
        </div>
        <Link
          href="/assessment"
          className="text-xs sm:text-sm text-blue-700 hover:underline font-semibold"
        >
          Xem tất cả
        </Link>
      </div>

      {/* 2 bước rõ ràng, chữ to chuẩn readability */}
      <div className="divide-y divide-slate-100">
        {MOCK_LEARNING_PATH.map((item) => {
          const isCurrent = item.status === "IN_PROGRESS";

          return (
            <div
              key={item.id}
              className={`py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${
                isCurrent ? "bg-blue-50/50 -mx-2 px-2" : ""
              }`}
            >
              <div className="flex items-start gap-3 min-w-0 flex-1">
                {/* Số thứ tự bước */}
                <span
                  className={`w-7 h-7 rounded-none flex items-center justify-center text-sm font-bold shrink-0 mt-0.5 ${
                    isCurrent
                      ? "bg-[#0A3268] text-white"
                      : "bg-slate-100 text-slate-700 border border-slate-200"
                  }`}
                >
                  {item.stepOrder}
                </span>

                <div className="space-y-1.5 min-w-0">
                  {/* Tiêu đề & chuyên khoa */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                      {item.title}
                    </h4>
                    <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 border border-slate-200/80">
                      {item.specialty}
                    </span>
                  </div>

                  {/* Mô tả chi tiết */}
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {item.description}
                  </p>

                  {/* Mục tiêu & thời lượng */}
                  <div className="text-xs text-slate-700 flex items-center gap-2 flex-wrap pt-0.5">
                    <span className="text-slate-400">Trọng tâm:</span>
                    <span className="font-semibold text-[#0A3268]">{item.competencyTarget}</span>
                    <span className="text-slate-300">•</span>
                    <span className="text-slate-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" /> {item.estimatedHours}
                    </span>
                  </div>
                </div>
              </div>

              {/* Nút hành động */}
              <div className="shrink-0 pl-10 sm:pl-0">
                <Link
                  href={item.actionUrl}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-none transition-colors ${
                    isCurrent
                      ? "text-white bg-[#0A3268] hover:bg-blue-800"
                      : "text-blue-900 bg-blue-50 border border-blue-200 hover:bg-blue-100"
                  }`}
                >
                  <span>Bắt đầu học</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
