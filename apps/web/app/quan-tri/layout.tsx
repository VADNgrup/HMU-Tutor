import { Suspense } from "react";
import { AdminLayoutWrapper } from "@/features/admin/components/AdminLayoutWrapper";

export const instant = false;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AdminLayoutWrapper>{children}</AdminLayoutWrapper>
    </Suspense>
  );
}

