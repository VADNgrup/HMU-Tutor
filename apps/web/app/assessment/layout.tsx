import { Suspense } from "react";
import { Header } from "@/components/common/Header";
import { Spinner } from "@/components/common/Spinner";

export default function AssessmentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col">
      <Suspense fallback={<div className="h-16 w-full border-b border-slate-100 bg-white" />}>
        <Header />
      </Suspense>
      <main className="flex-1 w-full">
        <Suspense fallback={<Spinner text="Đang tải..." />}>
          {children}
        </Suspense>
      </main>
    </div>
  );
}
