"use client";

import { useAuth } from "@/context/AuthContext";
import { useAdvisorData } from "../hooks/useAdvisorData";
import { CompetencyMatrix } from "./CompetencyMatrix";
import { LearningPathPlan } from "./LearningPathPlan";
import { Card, CardContent } from "@/components/ui/card";

export function AdvisorView() {
  const { user } = useAuth();
  const { paths, competencies, loading } = useAdvisorData();

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="rounded-2xl bg-[#0A3268] text-white p-6 sm:p-8 space-y-2">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          Cố vấn học tập Y khoa cá nhân hóa
        </h1>
        <p className="text-xs sm:text-sm text-blue-100 max-w-3xl leading-relaxed">
          Hệ thống phân tích hồ sơ năng lực lâm sàng của {user?.full_name || "bác sĩ / học viên"}, 
          đối chiếu với dữ liệu kiểm tra lý thuyết và thực hành OSCE để định hướng lộ trình học tập tối ưu.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-8">
          <CompetencyMatrix competencies={competencies} loading={loading} />
        </div>

        <div className="lg:col-span-5 space-y-8">
          <LearningPathPlan steps={paths} loading={loading} />
        </div>
      </div>
    </div>
  );
}
