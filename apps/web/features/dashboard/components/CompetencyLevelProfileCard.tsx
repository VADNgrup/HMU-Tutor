"use client";

import { Award } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdvisorCompetencyProfile } from "@/features/advisor/components/AdvisorCompetencyProfile";
import { LearningProfileResponse } from "../types/dashboard.types";

interface CompetencyLevelProfileCardProps {
  profile: LearningProfileResponse | null;
  loading: boolean;
}

export function CompetencyLevelProfileCard({ profile, loading }: CompetencyLevelProfileCardProps) {
  return (
    <Card className="rounded-none border-slate-200 bg-white shadow-none">
      <CardHeader className="py-4 px-6 border-b border-slate-100 flex flex-row items-center justify-between">
        <div className="flex items-center gap-3.5">
          <Award className="w-6 h-6 text-[#0A3268] stroke-[2.2] shrink-0" />
          <div>
            <CardTitle className="text-lg font-bold text-slate-900 tracking-normal">
              Hồ sơ năng lực học viên
            </CardTitle>
            <p className="text-sm text-slate-500 mt-0.5">
              Tiến trình chuẩn hóa năng lực lâm sàng theo thang đo ACGME & chuẩn đào tạo HMU
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <AdvisorCompetencyProfile profile={profile} loading={loading} error="" borderless compact />
      </CardContent>
    </Card>
  );
}
