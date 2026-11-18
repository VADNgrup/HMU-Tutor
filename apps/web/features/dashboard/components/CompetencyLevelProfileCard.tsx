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
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };

  const rawFramework = profile?.framework_progress;
  if (Array.isArray(rawFramework)) {
    rawFramework.forEach((fw) => {
      fw.domain_competencies?.forEach((dom) => {
        dom.competencies?.forEach((comp) => {
          const lvl = comp.level;
          if (typeof lvl === "number" && counts[lvl] !== undefined) {
            counts[lvl] += 1;
          }
        });
      });
    });
  } else if (rawFramework?.competencies) {
    rawFramework.competencies.forEach((c) => {
      const lvl = c.current_level;
      if (typeof lvl === "number" && counts[lvl] !== undefined) {
        counts[lvl] += 1;
      }
    });
  }

  const levelConfigs = [
    {
      level: 1,
      name: "LEVEL 1",
      desc: "Cần giám sát",
      count: counts[1],
      textColor: "text-rose-600",
    },
    {
      level: 2,
      name: "LEVEL 2",
      desc: "Giám sát trực tiếp",
      count: counts[2],
      textColor: "text-amber-600",
    },
    {
      level: 3,
      name: "LEVEL 3",
      desc: "Giám sát gián tiếp",
      count: counts[3],
      textColor: "text-blue-600",
    },
    {
      level: 4,
      name: "LEVEL 4",
      desc: "Không cần người giám sát",
      count: counts[4],
      textColor: "text-emerald-600",
    },
  ];

  return (
    <Card className="rounded-none border-slate-200 bg-white shadow-none">
      <CardHeader className="py-4 px-6 border-b border-slate-100 flex flex-row items-center justify-between">
        <div className="flex items-center gap-3.5">
          <Award className="w-6 h-6 text-blue-600 stroke-[2.2] shrink-0" />
          <div>
            <CardTitle className="text-lg font-bold text-slate-900 tracking-normal">
              Hồ sơ năng lực học viên theo Level
            </CardTitle>
            <p className="text-sm text-slate-500 mt-1">
              Phân loại mức độ năng lực chuẩn hóa (Level 1 - Level 4)
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-5">
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="p-4 border border-slate-200 bg-slate-50/70 flex items-center justify-between animate-pulse"
              >
                <div className="space-y-2 flex-1 pr-3">
                  <div className="h-4 w-16 bg-slate-200" />
                  <div className="h-3.5 w-28 bg-slate-200" />
                </div>
                <div className="h-8 w-10 bg-slate-200 pl-4 border-l border-slate-200" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {levelConfigs.map(({ level, name, desc, count, textColor }) => (
              <div
                key={level}
                className="p-4 border border-slate-200 bg-slate-50/80 hover:bg-slate-50 hover:border-slate-300 transition-colors flex items-center justify-between"
              >
                <div className="min-w-0 pr-3">
                  <span className={`text-sm font-extrabold uppercase tracking-wide block ${textColor}`}>
                    {name}
                  </span>
                  <p className="text-xs text-slate-600 truncate mt-1 font-medium" title={desc}>
                    {desc}
                  </p>
                </div>
                <div className="flex items-baseline gap-1 shrink-0 pl-4 border-l border-slate-200">
                  <span className="text-2xl font-black text-slate-900 tracking-tight">{count}</span>
                  <span className="text-xs font-semibold text-slate-400">NL</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
