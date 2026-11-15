import { Suspense } from "react";
import { TestEditorPage } from "@/features/admin/components/TestEditorPage";
import { Spinner } from "@/components/common/Spinner";

export default function CreateTestPage() {
  return (
    <Suspense fallback={<div className="py-20 flex justify-center"><Spinner text="Đang khởi tạo trình soạn thảo đề thi..." /></div>}>
      <TestEditorPage mode="create" />
    </Suspense>
  );
}
