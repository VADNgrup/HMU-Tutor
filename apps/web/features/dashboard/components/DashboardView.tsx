"use client";

import { useAuth } from "@/context/AuthContext";
import { useDashboardData } from "../hooks/useDashboardData";
import { WelcomeBanner } from "./WelcomeBanner";
import { RecentTestSessionsCard } from "./RecentTestSessionsCard";
import { KnowledgeGapsCard } from "./KnowledgeGapsCard";

export function DashboardView() {
  const { user } = useAuth();
  const { profile, learningPath, classes, testSessions, loading } = useDashboardData();

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <WelcomeBanner
        user={user}
        classes={classes}
        loadingClasses={loading}
      />

      <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-stretch">
        <div className="lg:col-span-6">
          <RecentTestSessionsCard sessions={testSessions} loading={loading} />
        </div>

        <div className="lg:col-span-4">
          <KnowledgeGapsCard
            profile={profile}
            learningPath={learningPath}
            loading={loading}
          />
        </div>
      </div>
    </div>
  );
}
