"use client";

import { use } from "react";
import { MiniCexRoomContent } from "@/features/minicex/components/MiniCexRoomContent";

export default function MiniCexExamPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const resolvedParams = use(params);
  return <MiniCexRoomContent sessionId={resolvedParams.sessionId} />;
}
