"use client";

import { useEffect, useState } from "react";
import {
  ClassItem,
  LearningPathStepResponse,
  LearningProfileResponse,
  TheoryTestSession,
} from "../types/dashboard.types";
import {
  fetchMyClasses,
  fetchMyLearningPath,
  fetchMyLearningProfile,
  fetchMyTheorySessions,
} from "../services/dashboard.api";

export function useDashboardData() {
  const [profile, setProfile] = useState<LearningProfileResponse | null>(null);
  const [learningPath, setLearningPath] = useState<LearningPathStepResponse[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [testSessions, setTestSessions] = useState<TheoryTestSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadAll() {
      setLoading(true);
      try {
        const [profData, pathData, classData, sessionData] = await Promise.all([
          fetchMyLearningProfile(),
          fetchMyLearningPath(),
          fetchMyClasses(5),
          fetchMyTheorySessions(5),
        ]);

        if (isMounted) {
          setProfile(profData);
          setLearningPath(pathData);
          setClasses(classData.classes || []);
          setTestSessions(sessionData.items || []);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadAll();

    return () => {
      isMounted = false;
    };
  }, []);

  return {
    profile,
    learningPath,
    classes,
    testSessions,
    loading,
  };
}
