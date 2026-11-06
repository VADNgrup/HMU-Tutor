"use client";

import { useEffect, useState } from "react";
import { fetchAdminUsers, updateAdminUser } from "../services/admin.api";
import { AdminUserItem } from "../types/admin.types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/common/Spinner";
import { Shield, UserCheck, Users } from "lucide-react";

export function UserManagement() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetchAdminUsers();
      setUsers(res || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRoleChange = async (userId: string, newRole: AdminUserItem["role"]) => {
    setUpdatingId(userId);
    try {
      const updated = await updateAdminUser(userId, { role: newRole });
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: updated.role } : u)));
    } catch {
      //
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
          Quản lý Tài khoản & Phân quyền
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Danh mục người dùng hệ thống HMU, quản lý quyền hạn của Giảng viên, Bác sĩ nội trú và Sinh viên
        </p>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải danh sách người dùng..." />
        </div>
      ) : users.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-slate-200 p-12 text-center bg-white">
          <Users className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Chưa có người dùng nào</h3>
        </Card>
      ) : (
        <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50/70">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Họ và tên & Email
                </TableHead>
                <TableHead className="w-[180px] text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Vai trò hiện tại
                </TableHead>
                <TableHead className="w-[140px] text-xs font-bold text-slate-700 uppercase tracking-wider text-center">
                  Trạng thái
                </TableHead>
                <TableHead className="w-[240px] text-right text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Cập nhật phân quyền
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {users.map((u) => {
                const initials = (u.full_name || "BS")
                  .split(" ")
                  .filter(Boolean)
                  .slice(-2)
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase();

                const isUpdating = updatingId === u.id;

                return (
                  <TableRow key={u.id} className="hover:bg-slate-50/60 transition-colors">
                    <TableCell>
                      <div className="flex items-center gap-3.5">
                        <Avatar className="h-10 w-10 border border-slate-200 shrink-0">
                          {u.avatar_url && <AvatarImage src={u.avatar_url} alt={u.full_name} />}
                          <AvatarFallback className="bg-blue-50 text-blue-700 font-bold text-xs">
                            {initials}
                          </AvatarFallback>
                        </Avatar>
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-bold text-slate-900 text-sm truncate">{u.full_name}</p>
                          <p className="text-xs text-slate-500 truncate">{u.email}</p>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      <span className="text-sm font-medium text-slate-800">
                        {u.role === "SYSTEM_ADMIN"
                          ? "Quản trị viên"
                          : u.role === "TEACHER"
                          ? "Giảng viên"
                          : u.role === "RESIDENT"
                          ? "Bác sĩ Nội trú"
                          : "Sinh viên"}
                      </span>
                    </TableCell>

                    <TableCell className="text-center">
                      <span className="text-xs font-medium text-slate-600">
                        Hoạt động
                      </span>
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex justify-end">
                        <Select
                          value={u.role}
                          disabled={isUpdating}
                          onValueChange={(val) => handleRoleChange(u.id, val as AdminUserItem["role"])}
                        >
                          <SelectTrigger className="w-52 h-9 rounded-xl border-slate-200 text-xs font-semibold">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="STUDENT">Sinh viên (STUDENT)</SelectItem>
                            <SelectItem value="RESIDENT">Bác sĩ Nội trú (RESIDENT)</SelectItem>
                            <SelectItem value="TEACHER">Giảng viên (TEACHER)</SelectItem>
                            <SelectItem value="SYSTEM_ADMIN">Quản trị viên (ADMIN)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
