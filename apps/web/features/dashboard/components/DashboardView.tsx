"use client";

import { useAuth } from "@/context/AuthContext";
import { useDashboardData } from "../hooks/useDashboardData";
import { WelcomeBanner } from "./WelcomeBanner";
import { LearningPathCard } from "./LearningPathCard";
import { KnowledgeGapsCard } from "./KnowledgeGapsCard";
import { CompetencyLevelProfileCard } from "./CompetencyLevelProfileCard";

export function DashboardView() {
  const { user } = useAuth();
  const { profile, learningPath, classes, loading } = useDashboardData();

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <WelcomeBanner
        user={user}
        classes={classes}
        loadingClasses={loading}
      />

      <CompetencyLevelProfileCard profile={profile} loading={loading} />

      <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-stretch">
        <div className="lg:col-span-6">
          <LearningPathCard steps={learningPath} loading={loading} />
        </div>

        <div className="lg:col-span-4">
          <KnowledgeGapsCard loading={loading} />
        </div>
      </div>
    </div>
  );
}
