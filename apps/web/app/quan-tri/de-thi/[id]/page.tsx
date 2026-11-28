import { Suspense } from "react";
import { TestEditorPage } from "@/features/admin/components/TestEditorPage";
import { Spinner } from "@/components/common/Spinner";

export const metadata = {
  title: "Soạn thảo Đề thi | Quản trị vMedTAS",
};

export default async function EditTestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<div className="py-20 flex justify-center"><Spinner text="Đang tải trình soạn thảo đề thi..." /></div>}>
      <TestEditorPage mode="edit" testId={id} />
    </Suspense>
  );
}
