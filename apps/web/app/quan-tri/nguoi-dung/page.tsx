import { UserManagement } from "@/features/admin/components/UserManagement";

export const metadata = {
  title: "Quản lý Người dùng & Phân quyền | Quản trị vMedTAS",
};

export default function AdminUsersPage() {
  return <UserManagement />;
}
