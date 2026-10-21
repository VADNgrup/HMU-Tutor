import { Suspense } from "react";
import { Spinner } from "@/components/common/Spinner";

export default function ExamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col antialiased">
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Spinner text="Đang tải phòng thi..." size={32} /></div>}>
        {children}
      </Suspense>
    </div>
  );
}
