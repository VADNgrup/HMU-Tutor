import { Suspense } from "react";
import { AdvisorView } from "@/features/advisor/components/AdvisorView";
import { Spinner } from "@/components/common/Spinner";

export default function AdvisorPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải AI Cố vấn học tập..." />
        </div>
      }
    >
      <AdvisorView />
    </Suspense>
  );
}
