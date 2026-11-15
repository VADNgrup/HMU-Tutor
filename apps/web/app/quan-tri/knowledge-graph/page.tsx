import { KnowledgeGraphManagement } from "@/features/admin/components/KnowledgeGraphManagement";

export const metadata = {
  title: "Đồ thị Tri thức Y khoa | Quản trị vMedTAS",
  description: "Mô hình hóa bản thể học y khoa, quản lý thực thể và bộ ba quan hệ ngữ nghĩa",
};

export default function KnowledgeGraphPage() {
  return <KnowledgeGraphManagement />;
}
