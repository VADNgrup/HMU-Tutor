"use client";

import { useEffect, useState } from "react";
import { fetchAdminUsers, updateAdminUser } from "../services/admin.api";
import { AdminUserItem } from "../types/admin.types";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Shield, UserCheck, Users, Search, RefreshCw } from "lucide-react";

const roleNameMap: Record<string, string> = {
  SYSTEM_ADMIN: "Quản trị viên",
  TEACHER: "Giảng viên",
  RESIDENT: "Bác sĩ Nội trú",
  STUDENT: "Sinh viên",
};

export function UserManagement() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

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

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      (u.full_name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q);
    const matchRole = roleFilter === "ALL" || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  const renderRoleBadge = (role: AdminUserItem["role"]) => {
    switch (role) {
      case "SYSTEM_ADMIN":
        return (
          <Badge className="bg-purple-50 text-purple-700 border-purple-200 text-xs font-bold rounded-none py-0.5 px-2.5">
            Quản trị viên
          </Badge>
        );
      case "TEACHER":
        return (
          <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-xs font-bold rounded-none py-0.5 px-2.5">
            Giảng viên
          </Badge>
        );
      case "RESIDENT":
        return (
          <Badge className="bg-teal-50 text-teal-700 border-teal-200 text-xs font-bold rounded-none py-0.5 px-2.5">
            Bác sĩ Nội trú
          </Badge>
        );
      case "STUDENT":
      default:
        return (
          <Badge variant="outline" className="text-slate-700 text-xs font-semibold rounded-none py-0.5 px-2.5">
            Sinh viên
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Quản lý Tài khoản & Phân quyền
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Danh mục người dùng hệ thống HMU, quản lý quyền hạn của Giảng viên, Bác sĩ nội trú và Sinh viên
          </p>
        </div>

        <Button
          variant="outline"
          onClick={loadData}
          disabled={loading}
          className="rounded-none h-11 px-5 text-sm font-semibold gap-2 border-slate-200 cursor-pointer hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span>Làm mới danh sách</span>
        </Button>
      </div>

      <Card className="rounded-none border-slate-200/80 bg-white shadow-xs p-4">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Tìm kiếm người dùng theo họ tên hoặc email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-10 rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
            />
          </div>

          <div className="w-full sm:w-56">
            <Select value={roleFilter} onValueChange={(val) => setRoleFilter(val || "ALL")}>
              <SelectTrigger className="h-10 rounded-none border-slate-200 text-xs font-medium bg-white">
                <SelectValue placeholder="Lọc theo vai trò" />
              </SelectTrigger>
              <SelectContent className="rounded-none bg-white border border-slate-200">
                <SelectItem value="ALL">Tất cả vai trò</SelectItem>
                <SelectItem value="STUDENT">Sinh viên</SelectItem>
                <SelectItem value="RESIDENT">Bác sĩ Nội trú</SelectItem>
                <SelectItem value="TEACHER">Giảng viên</SelectItem>
                <SelectItem value="SYSTEM_ADMIN">Quản trị viên</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải danh sách người dùng..." />
        </div>
      ) : filteredUsers.length === 0 ? (
        <Card className="rounded-none border-dashed border-slate-200 p-12 text-center bg-white">
          <Users className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Không tìm thấy người dùng</h3>
          <p className="text-sm text-slate-500 mt-1">Chưa có người dùng khớp với điều kiện tìm kiếm.</p>
        </Card>
      ) : (
        <Card className="rounded-none border-slate-200 bg-white shadow-none overflow-hidden">
          <div className="overflow-x-auto">
            <Table className="w-full">
              <colgroup>
                <col className="w-14" />
                <col />
                <col className="w-48" />
                <col className="w-32" />
                <col className="w-60" />
              </colgroup>
              <TableHeader className="bg-slate-50 border-b border-slate-200">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-14 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    STT
                  </TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-4">
                    Họ và tên & Email
                  </TableHead>
                  <TableHead className="w-48 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-3">
                    Vai trò hiện tại
                  </TableHead>
                  <TableHead className="w-32 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    Trạng thái
                  </TableHead>
                  <TableHead className="w-60 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    Cập nhật phân quyền
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100">
                {filteredUsers.map((u, idx) => {
                  const initials = (u.full_name || "BS")
                    .split(" ")
                    .filter(Boolean)
                    .slice(-2)
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase();

                  const isUpdating = updatingId === u.id;

                  return (
                    <TableRow key={u.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="w-14 text-center align-middle py-3 px-2 text-xs font-semibold text-slate-600 font-mono">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="align-middle py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 rounded-full border border-slate-200 shrink-0">
                            {u.avatar_url && <AvatarImage src={u.avatar_url} alt={u.full_name} className="rounded-full" />}
                            <AvatarFallback className="bg-blue-100 text-[#0A3268] font-bold text-xs rounded-full">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div className="space-y-0.5 min-w-0">
                            <p className="font-bold text-slate-900 text-sm truncate">{u.full_name}</p>
                            <p className="text-xs text-slate-500 font-mono truncate">{u.email}</p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="w-48 text-center align-middle py-3 px-3">
                        {renderRoleBadge(u.role)}
                      </TableCell>

                      <TableCell className="w-32 text-center align-middle py-3 px-2">
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-bold rounded-none py-0.5 px-2">
                          Hoạt động
                        </Badge>
                      </TableCell>

                      <TableCell className="w-60 text-center align-middle py-3 px-2">
                        <div className="flex justify-center">
                          <Select
                            value={u.role}
                            disabled={isUpdating}
                            onValueChange={(val) => handleRoleChange(u.id, val as AdminUserItem["role"])}
                          >
                            <SelectTrigger className="w-48 h-8 rounded-none border-slate-200 text-xs font-semibold bg-white cursor-pointer">
                              <SelectValue>
                                {roleNameMap[u.role] || u.role}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent className="rounded-none bg-white border border-slate-200 shadow-md">
                              <SelectItem value="STUDENT">Sinh viên</SelectItem>
                              <SelectItem value="RESIDENT">Bác sĩ Nội trú</SelectItem>
                              <SelectItem value="TEACHER">Giảng viên</SelectItem>
                              <SelectItem value="SYSTEM_ADMIN">Quản trị viên</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 font-medium">
            <span>
              Hiển thị <span className="font-bold text-slate-900">{filteredUsers.length}</span> trên tổng số <span className="font-bold text-slate-900">{users.length}</span> người dùng
            </span>
          </div>
        </Card>
      )}
    </div>
  );
}
