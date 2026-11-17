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
      <CardHeader className="py-3 px-5 border-b border-slate-100 flex flex-row items-center justify-between">
        <div className="flex items-center gap-3">
          <Award className="w-5 h-5 text-blue-600 stroke-[2.2] shrink-0" />
          <div>
            <CardTitle className="text-base font-bold text-slate-900 tracking-normal">
              Hồ sơ năng lực học viên theo Level
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Phân loại mức độ năng lực chuẩn hóa (Level 1 - Level 4)
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4">
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="p-3 border border-slate-200 bg-slate-50/70 flex items-center justify-between animate-pulse"
              >
                <div className="space-y-1.5 flex-1 pr-2">
                  <div className="h-3 w-14 bg-slate-200" />
                  <div className="h-2.5 w-24 bg-slate-200" />
                </div>
                <div className="h-6 w-8 bg-slate-200 pl-3 border-l border-slate-200" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {levelConfigs.map(({ level, name, desc, count, textColor }) => (
              <div
                key={level}
                className="p-3 border border-slate-200 bg-slate-50/70 flex items-center justify-between"
              >
                <div className="min-w-0 pr-2">
                  <span className={`text-xs font-bold uppercase tracking-wide block ${textColor}`}>
                    {name}
                  </span>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5" title={desc}>
                    {desc}
                  </p>
                </div>
                <div className="flex items-baseline gap-1 shrink-0 pl-3 border-l border-slate-200">
                  <span className="text-xl font-bold text-slate-900">{count}</span>
                  <span className="text-[10px] text-slate-500">NL</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
