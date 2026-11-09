"use client";

import { use, useEffect, useState } from "react";
import { MiniCexRoomContent } from "@/features/minicex/components/MiniCexRoomContent";
import { CbdRoomContent } from "@/features/minicex/components/CbdRoomContent";
import { fetchSessionDetail } from "@/features/minicex/services/mini-cex.api";
import { Spinner } from "@/components/common/Spinner";

export default function ClinicalExamPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const resolvedParams = use(params);
  const sessionId = resolvedParams.sessionId;
  const [assessmentType, setAssessmentType] = useState<"MINI_CEX" | "CBD" | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSessionDetail(sessionId)
      .then((data) => {
        setAssessmentType(data.assessment_type === "CBD" ? "CBD" : "MINI_CEX");
      })
      .catch(() => {
        setAssessmentType("MINI_CEX");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [sessionId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner text="Đang tải phiên khảo thí lâm sàng..." />
      </div>
    );
  }

  if (assessmentType === "CBD") {
    return <CbdRoomContent sessionId={sessionId} />;
  }

  return <MiniCexRoomContent sessionId={sessionId} />;
}
