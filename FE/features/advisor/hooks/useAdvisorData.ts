"use client";

import { useState, useEffect } from "react";
import {
  fetchMyLearningProfile,
  fetchMyLearningPath,
  fetchMyTheorySessions,
} from "../services/advisor.api";
import { LearningProfileResponse, LearningPathStepResponse } from "../types/advisor.types";
import { TheoryTestSession } from "@/features/dashboard/types/dashboard.types";

export interface TopicCompetency {
  topicName: string;
  topicCode: string;
  totalAttempts: number;
  highestScore: number;
  maxScore: number;
  averageScore: number;
  accuracyRate: number;
  level: "Cần cải thiện" | "Đạt chuẩn" | "Nắm vững";
}

export function useAdvisorData() {
  const [profile, setProfile] = useState<LearningProfileResponse | null>(null);
  const [paths, setPaths] = useState<LearningPathStepResponse[]>([]);
  const [sessions, setSessions] = useState<TheoryTestSession[]>([]);
  const [competencies, setCompetencies] = useState<TopicCompetency[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      try {
        setLoading(true);
        const [profData, pathData, sessionsData] = await Promise.allSettled([
          fetchMyLearningProfile(),
          fetchMyLearningPath(),
          fetchMyTheorySessions(),
        ]);

        if (!isMounted) return;

        if (profData.status === "fulfilled") {
          setProfile(profData.value);
        }

        if (pathData.status === "fulfilled") {
          setPaths(pathData.value || []);
        }

        if (sessionsData.status === "fulfilled") {
          const list = (sessionsData.value?.items || []) as TheoryTestSession[];
          setSessions(list);

          const topicMap: Record<
            string,
            {
              topicName: string;
              topicCode: string;
              scores: number[];
              maxScore: number;
            }
          > = {};

          list.forEach((s) => {
            const topicName = s.test_snapshot?.topic_name || "Lý thuyết Y khoa chung";
            const topicCode = s.test_snapshot?.topic_code || "GENERAL";
            const score = s.total_score !== null && s.total_score !== undefined
              ? s.total_score
              : s.mcq_score !== null && s.mcq_score !== undefined
              ? s.mcq_score
              : null;
            const maxScore = s.total_max_score || 20;

            if (!topicMap[topicCode]) {
              topicMap[topicCode] = {
                topicName,
                topicCode,
                scores: [],
                maxScore,
              };
            }

            if (score !== null) {
              topicMap[topicCode].scores.push(score);
            }
          });

          const compList: TopicCompetency[] = Object.values(topicMap).map((item) => {
            const count = item.scores.length;
            const avg = count > 0 ? item.scores.reduce((a, b) => a + b, 0) / count : 0;
            const highest = count > 0 ? Math.max(...item.scores) : 0;
            const rate = item.maxScore > 0 ? (highest / item.maxScore) * 100 : 0;

            let level: "Cần cải thiện" | "Đạt chuẩn" | "Nắm vững" = "Cần cải thiện";
            if (rate >= 80) {
              level = "Nắm vững";
            } else if (rate >= 50) {
              level = "Đạt chuẩn";
            }

            return {
              topicName: item.topicName,
              topicCode: item.topicCode,
              totalAttempts: count,
              highestScore: Math.round(highest * 10) / 10,
              maxScore: item.maxScore,
              averageScore: Math.round(avg * 10) / 10,
              accuracyRate: Math.round(rate),
              level,
            };
          });

          setCompetencies(compList);
        }
      } catch (err: unknown) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : "Không thể tải dữ liệu cố vấn");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadData();

    return () => {
      isMounted = false;
    };
  }, []);

  return { profile, paths, sessions, competencies, loading, error };
}
