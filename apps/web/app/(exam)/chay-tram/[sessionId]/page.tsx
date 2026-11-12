"use client";

import { use } from "react";
import { OsceExamRoomContent } from "@/features/osce/components/OsceExamRoomContent";

export default function OsceExamSessionPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const resolvedParams = use(params);
  return <OsceExamRoomContent sessionId={resolvedParams.sessionId} />;
}
