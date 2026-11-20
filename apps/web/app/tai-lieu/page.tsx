import { Suspense } from "react";
import { ResourcesView } from "@/features/resources/components/ResourcesView";
import { Spinner } from "@/components/common/Spinner";

export default function ResourcesPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải kho học liệu..." />
        </div>
      }
    >
      <ResourcesView />
    </Suspense>
  );
}
