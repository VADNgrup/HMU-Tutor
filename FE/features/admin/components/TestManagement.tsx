"use client";

import { useEffect, useState } from "react";
import { fetchAdminTests, deleteAdminTest } from "../services/admin.api";
import { AdminTestItem } from "../types/admin.types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Spinner } from "@/components/common/Spinner";
import { Trash2, Clock, HelpCircle, Layers, CheckCircle2 } from "lucide-react";

export function TestManagement() {
  const [tests, setTests] = useState<AdminTestItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetchAdminTests(50);
      setTests(res.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDelete = async (id: string) => {
    try {
      await deleteAdminTest(id);
      setTests((prev) => prev.filter((t) => t.id !== id));
    } catch {
      //
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Quản lý Đề thi Khảo thí
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Danh mục các đề thi lý thuyết được kích hoạt cho các kỳ thi thử và lượng giá định kỳ
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex justify-center">
          <Spinner text="Đang tải danh sách đề thi..." />
        </div>
      ) : tests.length === 0 ? (
        <Card className="rounded-2xl border-dashed border-slate-200 p-12 text-center bg-white">
          <Layers className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Chưa có đề thi nào</h3>
          <p className="text-sm text-slate-500 mt-1">Đề thi sẽ được tạo từ các câu hỏi trong ngân hàng khảo thí.</p>
        </Card>
      ) : (
        <Card className="rounded-2xl border-slate-200/80 bg-white shadow-xs overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-50/70">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[140px] text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Mã đề
                </TableHead>
                <TableHead className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Tên đề thi & Chuyên đề
                </TableHead>
                <TableHead className="w-[130px] text-xs font-bold text-slate-700 uppercase tracking-wider text-center">
                  Số lượng câu
                </TableHead>
                <TableHead className="w-[130px] text-xs font-bold text-slate-700 uppercase tracking-wider text-center">
                  Thời lượng
                </TableHead>
                <TableHead className="w-[120px] text-xs font-bold text-slate-700 uppercase tracking-wider text-center">
                  Trạng thái
                </TableHead>
                <TableHead className="w-[80px] text-right text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Xóa
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {tests.map((t) => (
                <TableRow key={t.id} className="hover:bg-slate-50/60 transition-colors">
                  <TableCell className="font-mono font-bold text-blue-700 text-sm">
                    {t.code}
                  </TableCell>
                  <TableCell className="space-y-1">
                    <p className="text-sm font-bold text-slate-900">{t.title}</p>
                    <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md inline-block">
                      {t.topic_name}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span className="font-bold text-sm text-slate-800">{t.questions.length}</span>
                    <span className="text-xs text-slate-400 font-normal ml-1">câu</span>
                  </TableCell>
                  <TableCell className="text-center font-medium text-sm text-slate-700">
                    {t.time_limit_seconds ? Math.round(t.time_limit_seconds / 60) : 15} phút
                  </TableCell>
                  <TableCell className="text-center">
                    {t.is_active ? (
                      <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-semibold">
                        Đang mở thi
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-slate-400 text-xs">
                        Đã đóng
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(t.id)}
                      className="h-9 w-9 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
