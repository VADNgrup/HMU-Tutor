import { DocumentRepositoryManagement } from "@/features/admin/components/DocumentRepositoryManagement";

export const metadata = {
  title: "Kho Tài liệu Y khoa | Quản trị vMedTAS",
  description: "Quản lý kho tài liệu, hướng dẫn lâm sàng và văn bản y khoa tham chiếu",
};

export default function DocumentRepositoryPage() {
  return <DocumentRepositoryManagement />;
}
