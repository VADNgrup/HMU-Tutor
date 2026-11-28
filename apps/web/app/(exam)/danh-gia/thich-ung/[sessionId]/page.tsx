"use client";

import { use } from "react";
import { AdaptiveExamContent } from "@/features/assessment/components/AdaptiveExamContent";

export default function AdaptiveSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = use(params);

  return <AdaptiveExamContent sessionId={sessionId} />;
}
