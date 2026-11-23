"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { fetchAdminUsers, updateAdminUser, fetchAdminSpecialties, fetchAdminClasses, fetchAdminClassRoster, addClassMember, removeClassMember } from "../services/admin.api";
import { AdminUserItem, AdminClassItem } from "../types/admin.types";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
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
import { Users, Search, RefreshCw } from "lucide-react";

const roleNameMap: Record<string, string> = {
  SYSTEM_ADMIN: "Quản trị viên",
  TEACHER: "Giảng viên",
  RESIDENT: "Bác sĩ Nội trú",
  STUDENT: "Sinh viên",
};

export function UserManagement() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "SYSTEM_ADMIN";
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [specialties, setSpecialties] = useState<Array<{ code: string; name: string }>>([]);
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [members, setMembers] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");
      const [res, specs] = await Promise.all([fetchAdminUsers(), fetchAdminSpecialties()]);
      setUsers(res || []);
      setSpecialties(specs);
      const allClasses: AdminClassItem[] = [];
      let offset = 0;
      while (true) {
        const page = await fetchAdminClasses(100, offset);
        allClasses.push(...page.classes); offset += page.classes.length;
        if (!page.classes.length || offset >= page.total) break;
      }
      const rosters = await Promise.all(allClasses.map(async (cls) => {
        const ids: string[] = [];
        while (true) {
          const page = await fetchAdminClassRoster(cls.id, ids.length);
          ids.push(...page.members.map((member) => member.user_id));
          if (!page.members.length || ids.length >= page.total) break;
        }
        return [cls.id, ids];
      }));
      setClasses(allClasses); setMembers(Object.fromEntries(rosters));
    } catch (err) {
      setClasses([]); setSpecialties([]);
      setError(err instanceof Error ? err.message : "Không tải được dữ liệu.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUserChange = async (userId: string, payload: Partial<AdminUserItem>) => {
    setUpdatingId(userId);
    setError("");
    try {
      const updated = await updateAdminUser(userId, payload);
      setUsers((prev) => prev.map((u) => u.id === userId ? updated : u));
      notifyAdminSuccess("Đã cập nhật phân quyền người dùng");
    } catch (err) {
      notifyAdminError(err, "Không cập nhật được người dùng");
      setError(err instanceof Error ? err.message : "Không cập nhật được người dùng.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleClassChange = async (user: AdminUserItem, selected: string[]) => {
    const cls = classes.find((item) => selected.includes(item.id) !== !!members[item.id]?.includes(user.id));
    if (!cls || (user.role !== "RESIDENT" && user.role !== "STUDENT")) return;
    setUpdatingId(user.id); setError("");
    try {
      const adding = selected.includes(cls.id);
      if (adding) await addClassMember(cls.id, user.id, user.role); else await removeClassMember(cls.id, user.id);
      setMembers((prev) => ({ ...prev, [cls.id]: adding ? [...(prev[cls.id] || []), user.id] : prev[cls.id].filter((id) => id !== user.id) }));
      notifyAdminSuccess(adding ? `Đã thêm vào lớp ${cls.name}` : `Đã xóa khỏi lớp ${cls.name}`);
    } catch (err) {
      notifyAdminError(err, "Không cập nhật được lớp học");
      setError(err instanceof Error ? err.message : "Không cập nhật được lớp học.");
    }
    finally { setUpdatingId(null); }
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      (u.full_name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q);
    const matchRole = roleFilter === "ALL" || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  if (!isSuperAdmin) {
    return (
      <Card className="p-12 text-center border-dashed rounded-none bg-white">
        <Users className="h-12 w-12 text-slate-300 mx-auto mb-3" />
        <h3 className="text-base font-bold text-slate-800">Quyền truy cập bị giới hạn</h3>
        <p className="text-sm text-slate-500 mt-1">Chức năng quản trị người dùng và phân quyền RBAC chỉ dành cho Quản trị viên hệ thống.</p>
      </Card>
    );
  }

  const renderRoleBadge = (role: AdminUserItem["role"]) => {
    switch (role) {
      case "SYSTEM_ADMIN":
        return (
          <Badge className="bg-purple-50 text-purple-700 border-purple-200 text-xs font-bold rounded-none py-0.5 px-2.5 font-bold">
            Quản trị viên
          </Badge>
        );
      case "TEACHER":
        return (
          <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-xs font-bold rounded-none py-0.5 px-2.5 font-bold">
            Giảng viên
          </Badge>
        );
      case "RESIDENT":
        return (
          <Badge className="bg-teal-50 text-teal-700 border-teal-200 text-xs font-bold rounded-none py-0.5 px-2.5 font-bold">
            Bác sĩ Nội trú
          </Badge>
        );
      case "STUDENT":
      default:
        return (
          <Badge variant="outline" className="text-slate-700 text-xs font-semibold rounded-none py-0.5 px-2.5 font-bold border-slate-200">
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
            Quản lý Người dùng & Phân quyền Truy cập (RBAC)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Quản trị vòng đời tài khoản, xác thực SSO và phân quyền vai trò Giảng viên, Bác sĩ nội trú, Sinh viên
          </p>
        </div>

        <Button
          variant="outline"
          onClick={loadData}
          disabled={loading || !!updatingId}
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

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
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
                <col className="w-[180px]" />
                <col className="w-[180px]" />
                <col className="w-[180px]" />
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
                  <TableHead className="w-[180px] text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">
                    Cập nhật phân quyền
                  </TableHead>
                  <TableHead className="w-[180px] text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">Chuyên ngành</TableHead>
                  <TableHead className="w-[180px] text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">Lớp học</TableHead>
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

                  const isUpdating = updatingId !== null;

                  return (
                    <TableRow key={u.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="w-14 text-center align-middle py-3.5 px-2 text-sm text-slate-500 font-mono">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="align-middle py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 rounded-full border border-slate-200 shrink-0">
                            {u.avatar_url && <AvatarImage src={u.avatar_url} alt={u.full_name} className="rounded-full" />}
                            <AvatarFallback className="bg-blue-100 text-[#0A3268] font-bold text-xs rounded-full">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div className="space-y-0.5 min-w-0">
                            <p className="font-medium text-slate-800 text-sm truncate">{u.full_name}</p>
                            <p className="text-xs text-slate-500 font-mono truncate">{u.email}</p>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="w-48 text-center align-middle py-3 px-3">
                        {renderRoleBadge(u.role)}
                      </TableCell>

                      <TableCell className="w-32 text-center align-middle py-3 px-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                          <span>Hoạt động</span>
                        </span>
                      </TableCell>

                      <TableCell className="w-[180px] text-center align-middle py-3 px-2">
                        <div className="flex justify-center">
                          <Select
                            value={u.role}
                            disabled={isUpdating}
                            onValueChange={(val) => { if (val) handleUserChange(u.id, { role: val as AdminUserItem["role"] }); }}
                          >
                            <SelectTrigger className="w-40 h-8 rounded-none border-slate-200 text-xs font-normal text-slate-700 bg-white cursor-pointer">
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
                      <TableCell className="w-[180px] align-middle py-3 px-2"><div className="flex justify-center">
                        <Select value={u.specialty_code || "__none__"} disabled={isUpdating || !specialties.length} onValueChange={(value) => { if (value) handleUserChange(u.id, { specialty_code: value === "__none__" ? null : value }); }}>
                          <SelectTrigger className="w-40 h-8 rounded-none border-slate-200 text-xs font-normal text-slate-700 bg-white cursor-pointer"><SelectValue className="truncate">{specialties.find((item) => item.code === u.specialty_code)?.name || u.specialty_code || "Chưa chọn"}</SelectValue></SelectTrigger>
                          <SelectContent className="rounded-none bg-white border border-slate-200 shadow-md"><SelectItem value="__none__">Chưa chọn</SelectItem>{specialties.map((item) => <SelectItem key={item.code} value={item.code}>{item.name}</SelectItem>)}</SelectContent>
                        </Select>
                      </div></TableCell>
                      <TableCell className="w-[180px] align-middle py-3 px-2"><div className="flex justify-center">
                        {u.role === "RESIDENT" || u.role === "STUDENT" ? <Select multiple value={classes.filter((cls) => members[cls.id]?.includes(u.id)).map((cls) => cls.id)} disabled={isUpdating || !classes.length} onValueChange={(values) => handleClassChange(u, values)}>
                          <SelectTrigger className="w-40 h-8 rounded-none border-slate-200 text-xs font-normal text-slate-700 bg-white cursor-pointer"><SelectValue className="truncate">{classes.filter((cls) => members[cls.id]?.includes(u.id)).map((cls) => cls.name).join(", ") || "Chưa chọn"}</SelectValue></SelectTrigger>
                          <SelectContent className="rounded-none bg-white border border-slate-200 shadow-md">{classes.filter((cls) => cls.is_active || members[cls.id]?.includes(u.id)).map((cls) => <SelectItem key={cls.id} value={cls.id}>{cls.name}</SelectItem>)}</SelectContent>
                        </Select> : <span className="text-xs text-slate-400">—</span>}
                      </div></TableCell>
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
