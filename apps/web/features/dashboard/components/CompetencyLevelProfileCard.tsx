"use client";

import { Award } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/common/Spinner";
import { LearningProfileResponse, CompetencyProgressItem } from "../types/dashboard.types";

interface CompetencyLevelProfileCardProps {
  profile: LearningProfileResponse | null;
  loading: boolean;
}

export function CompetencyLevelProfileCard({
  profile,
  loading,
}: CompetencyLevelProfileCardProps) {
  if (loading) {
    return (
      <Card className="rounded-none border-slate-200 bg-white p-5 flex items-center justify-center min-h-[140px] shadow-none">
        <Spinner size={24} />
      </Card>
    );
  }

  const framework = profile?.framework_progress;
  const competencies: CompetencyProgressItem[] = framework?.competencies || [];

  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  competencies.forEach((c) => {
    const lvl = c.current_level || 1;
    if (counts[lvl] !== undefined) {
      counts[lvl] += 1;
    }
  });

  const levelConfigs = [
    { level: 1, name: "Level 1", desc: "Cần giám sát", count: counts[1] },
    { level: 2, name: "Level 2", desc: "Giám sát trực tiếp", count: counts[2] },
    { level: 3, name: "Level 3", desc: "Giám sát gián tiếp", count: counts[3] },
    { level: 4, name: "Level 4", desc: "Không cần người giám sát", count: counts[4] },
  ];

  return (
    <Card className="rounded-none border-slate-200 bg-white shadow-none">
      <CardHeader className="py-3 px-5 border-b border-slate-100 flex flex-row items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Award className="w-5 h-5 text-slate-800 shrink-0" />
          <div>
            <CardTitle className="text-sm font-bold text-slate-900 tracking-normal">
              Hồ sơ năng lực học viên theo Level
            </CardTitle>
            <p className="text-xs text-slate-500">
              Phân loại mức độ năng lực chuẩn hóa (Level 1 - Level 4)
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 border border-slate-200 bg-slate-50 text-slate-700">
          Tổng số: {competencies.length} năng lực
        </span>
      </CardHeader>
      <CardContent className="p-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {levelConfigs.map(({ level, name, desc, count }) => (
            <div
              key={level}
              className="p-3 border border-slate-200 bg-slate-50/70 flex flex-col justify-between"
            >
              <div>
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  {name}
                </span>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-tight">{desc}</p>
              </div>
              <div className="mt-3 flex items-baseline justify-between border-t border-slate-200/80 pt-2">
                <span className="text-xl font-bold text-slate-900">{count}</span>
                <span className="text-[11px] text-slate-500">năng lực</span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
