"use client";

import { use } from "react";
import { ExamContent } from "@/features/assessment/components/ExamContent";

export default function SessionExamPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = use(params);

  return <ExamContent sessionId={sessionId} />;
}
