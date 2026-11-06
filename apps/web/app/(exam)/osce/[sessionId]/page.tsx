"use client";

import { use } from "react";
import { MiniCexRoomContent } from "@/features/osce/components/MiniCexRoomContent";

export default function LegacyOsceExamPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const resolvedParams = use(params);
  return <MiniCexRoomContent sessionId={resolvedParams.sessionId} />;
}
