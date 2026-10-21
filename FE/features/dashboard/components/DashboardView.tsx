"use client";

import { useAuth } from "@/context/AuthContext";
import { useDashboardData } from "../hooks/useDashboardData";
import { WelcomeBanner } from "./WelcomeBanner";
import { LearningPathCard } from "./LearningPathCard";
import { ClassListCard } from "./ClassListCard";
import { RecentTestSessionsCard } from "./RecentTestSessionsCard";

export function DashboardView() {
  const { user } = useAuth();
  const { learningPath, classes, testSessions, loading } = useDashboardData();

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <WelcomeBanner user={user} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-8">
          <LearningPathCard steps={learningPath} loading={loading} />
        </div>

        <div className="lg:col-span-4">
          <ClassListCard classes={classes} loading={loading} />
        </div>
      </div>

      <div className="w-full">
        <RecentTestSessionsCard sessions={testSessions} loading={loading} />
      </div>
    </div>
  );
}
