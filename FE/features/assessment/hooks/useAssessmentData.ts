"use client";

import { useEffect, useState } from "react";
import { TheoryTestItem } from "../types/assessment.types";
import { TheoryTestSession } from "@/features/dashboard/types/dashboard.types";
import { fetchMyTheorySessions, fetchTheoryTests } from "../services/assessment.api";

export function useAssessmentData() {
  const [tests, setTests] = useState<TheoryTestItem[]>([]);
  const [sessions, setSessions] = useState<TheoryTestSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setLoading(true);
      try {
        const [testsRes, sessionsRes] = await Promise.all([
          fetchTheoryTests(20),
          fetchMyTheorySessions(),
        ]);
        if (isMounted) {
          setTests(testsRes.items || []);
          setSessions(sessionsRes.items || []);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, []);

  const completedSessions = sessions.filter(
    (s) => s.status === "SUBMITTED" || s.total_score !== null || s.mcq_score !== null
  );

  const averageScore =
    completedSessions.length > 0
      ? (
          completedSessions.reduce(
            (acc, curr) =>
              acc + (curr.total_score !== null && curr.total_score !== undefined ? curr.total_score : curr.mcq_score || 0),
            0
          ) / completedSessions.length
        ).toFixed(1)
      : null;

  return {
    tests,
    sessions,
    completedCount: completedSessions.length,
    averageScore,
    loading,
  };
}
