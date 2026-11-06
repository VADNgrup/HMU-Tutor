"use client";

import { useEffect, useState } from "react";
import { fetchAdminClasses, createAdminClass, toggleClassActive } from "../services/admin.api";
import { AdminClassItem } from "../types/admin.types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/common/Spinner";
import { Plus, GraduationCap, Users } from "lucide-react";

export function ClassManagement() {
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [year, setYear] = useState("2025 - 2026");
  const [specialty, setSpecialty] = useState("NOI");
  const [creating, setCreating] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetchAdminClasses(50);
      setClasses(res.classes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await createAdminClass({
        name: name.trim(),
        academic_year: year,
        specialty_code: specialty,
      });
      setName("");
      setShowAdd(false);
      await loadData();
    } catch {
      //
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (classId: string) => {
    try {
      await toggleClassActive(classId);
      await loadData();
    } catch {
      //
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Quản lý Lớp học Đào tạo
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Danh mục các lớp học lâm sàng, niên khóa và trạng thái hoạt động của lớp
          </p>
        </div>

        <Button
          onClick={() => setShowAdd(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl h-11 px-5 font-semibold text-sm shadow-sm gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Tạo lớp học mới</span>
        </Button>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải danh sách lớp học..." />
        </div>
      ) : classes.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-slate-200 p-12 text-center bg-white">
          <GraduationCap className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Chưa có lớp học nào</h3>
          <p className="text-sm text-slate-500 mt-1">Hãy nhấn nút tạo lớp học mới ở trên.</p>
        </Card>
      ) : (
        <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50/70">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Tên lớp học đào tạo
                </TableHead>
                <TableHead className="w-[180px] text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Niên khóa
                </TableHead>
                <TableHead className="w-[140px] text-xs font-bold text-slate-700 uppercase tracking-wider text-center">
                  Học viên
                </TableHead>
                <TableHead className="w-[140px] text-xs font-bold text-slate-700 uppercase tracking-wider text-center">
                  Trạng thái
                </TableHead>
                <TableHead className="w-[120px] text-right text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Hành động
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {classes.map((cls) => (
                <TableRow key={cls.id} className="hover:bg-slate-50/60 transition-colors">
                  <TableCell className="font-bold text-slate-900 text-sm">
                    {cls.name}
                  </TableCell>
                  <TableCell className="text-sm text-slate-600 font-medium">
                    {cls.academic_year || "2025 - 2026"}
                  </TableCell>
                  <TableCell className="text-center">
                    <span className="font-bold text-sm text-slate-800">
                      {cls.members?.length || cls.members_count || 0}
                    </span>
                    <span className="text-xs text-slate-400 ml-1">thành viên</span>
                  </TableCell>
                  <TableCell className="text-center">
                    {cls.is_active ? (
                      <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-semibold">
                        Đang mở
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-slate-400 text-xs">
                        Đã đóng
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggle(cls.id)}
                      className="rounded-xl text-xs font-semibold h-8 px-3"
                    >
                      {cls.is_active ? "Đóng lớp" : "Mở lại"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="sm:max-w-md rounded-3xl p-6 sm:p-8 bg-white border border-slate-200 shadow-xl">
          <DialogHeader className="text-left space-y-1.5 pb-2">
            <DialogTitle className="text-xl font-bold text-slate-900">
              Tạo Lớp học Đào tạo mới
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-slate-500">
              Thiết lập lớp học mới cho sinh viên hoặc bác sĩ nội trú tham gia khảo thí.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="cname" className="text-xs font-bold text-slate-700">Tên lớp học</Label>
              <Input
                id="cname"
                required
                placeholder="Ví dụ: BSNT Nhi khoa K52"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-xl h-10 border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cyear" className="text-xs font-bold text-slate-700">Niên khóa đào tạo</Label>
              <Input
                id="cyear"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="rounded-xl h-10 border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cspec" className="text-xs font-bold text-slate-700">Mã chuyên khoa</Label>
              <Input
                id="cspec"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="rounded-xl h-10 border-slate-200 text-sm font-mono"
              />
            </div>

            <DialogFooter className="pt-4 border-t border-slate-100 flex flex-row items-center justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowAdd(false)}
                className="rounded-xl h-10 px-5 text-sm font-medium border-slate-200"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={creating}
                className="rounded-xl h-10 px-6 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-none cursor-pointer"
              >
                {creating ? "Đang tạo..." : "Xác nhận tạo lớp"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
