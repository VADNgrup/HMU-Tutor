"use client";

import { useEffect, useState } from "react";
import { fetchMedicalRecords, fetchMedicalRecord, deleteMedicalRecord } from "../services/admin.api";
import { MedicalRecordItem, MedicalRecordSummary } from "../types/admin.types";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { MedicalRecordForm } from "./MedicalRecordForm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/common/Spinner";
import { Plus, Eye, Edit2, Trash2, Search, ChevronLeft, ChevronRight, RefreshCw, MoreHorizontal, ArrowLeft } from "lucide-react";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";

interface MedicalRecordManagementProps {
  createTrigger?: number;
  refreshTrigger?: number;
}

export function MedicalRecordManagement({
  createTrigger,
  refreshTrigger,
}: MedicalRecordManagementProps = {}) {
  const [items, setItems] = useState<MedicalRecordSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<{ mode: "create" | "edit" | "view"; item?: MedicalRecordItem } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MedicalRecordSummary | null>(null);
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  useEffect(() => {
    if (createTrigger && createTrigger > 0) {
      setModal({ mode: "create" });
    }
  }, [createTrigger]);

  useEffect(() => {
    if (refreshTrigger && refreshTrigger > 0) {
      setRevision((value) => value + 1);
    }
  }, [refreshTrigger]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true); setError("");
      try {
        const res = await fetchMedicalRecords(pageSize, (page - 1) * pageSize, search);
        if (!cancelled) {
          const last = Math.max(1, Math.ceil(res.total / pageSize));
          if (page > last) setPage(last);
          setItems(res.items); setTotal(res.total);
        }
      } catch (err) { if (!cancelled) setError(err instanceof Error ? err.message : "Không tải được danh sách ca bệnh."); }
      finally { if (!cancelled) setLoading(false); }
    };
    load();
    return () => {
      cancelled = true;
      setModal(null);
    };
  }, [page, search, revision]);

  const openRecord = async (id: string, mode: "view" | "edit") => {
    setBusy(true); setError("");
    try { const item = await fetchMedicalRecord(id); setModal({ mode, item }); }
    catch (err) {
      notifyAdminError(err, "Không tải được chi tiết ca bệnh");
      setError(err instanceof Error ? err.message : "Không tải được chi tiết ca bệnh.");
    }
    finally { setBusy(false); }
  };
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true); setError("");
    try {
      await deleteMedicalRecord(deleteTarget.id);
      setDeleteTarget(null);
      setRevision((value) => value + 1);
      notifyAdminSuccess("Đã xóa ca bệnh thành công");
    }
    catch (err) {
      notifyAdminError(err, "Không thể xóa ca bệnh");
      setError(err instanceof Error ? err.message : "Không xóa được ca bệnh.");
    }
    finally { setBusy(false); }
  };

  if (modal) {
    const title =
      modal.mode === "view"
        ? "Chi tiết ca bệnh lâm sàng"
        : modal.mode === "edit"
        ? "Chỉnh sửa ca bệnh lâm sàng"
        : "Thêm ca bệnh mới";

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModal(null)}
              className="rounded-none h-10 px-3.5 border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer flex items-center gap-2"
              title="Quay lại danh sách ca bệnh"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Quay lại</span>
            </Button>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                {title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Thông tin bệnh án mẫu, tiền sử, bệnh sử và diễn biến lâm sàng.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => setModal(null)}
            className="rounded-none h-10 px-5 text-sm font-medium border-slate-200 cursor-pointer"
          >
            Đóng
          </Button>
        </div>

        <div className="bg-white border border-slate-200 p-6 sm:p-8 shadow-xs">
          <MedicalRecordForm
            key={`${modal.mode}-${modal.item?.id || "new"}`}
            item={modal.item}
            readOnly={modal.mode === "view"}
            onClose={() => setModal(null)}
            onSaved={() => {
              setModal(null);
              setRevision((value) => value + 1);
            }}
          />
        </div>
      </div>
    );
  }

  return <div className="space-y-6">
    <Card className="rounded-none border-slate-200 bg-white shadow-none overflow-hidden">
      <div className="p-4 border-b border-slate-200 bg-white">
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Tìm kiếm ca bệnh theo tiêu đề..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="pl-10 h-10 rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]"
          />
        </div>
      </div>
      {error && <p role="alert" className="p-4 text-sm text-red-600">{error}</p>}
      {loading ? (
        <div className="py-20 flex justify-center"><Spinner text="Đang tải ca bệnh..." /></div>
      ) : (
        <div>
          <div className="overflow-x-auto">
            <Table className="w-full">
              <colgroup>
                <col className="w-14" />
                <col />
                <col className="w-40" />
                <col className="w-24" />
                <col className="w-36" />
                <col className="w-16" />
              </colgroup>
              <TableHeader className="bg-slate-50 border-b border-slate-200">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-14 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">STT</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-4">Tiêu đề ca lâm sàng</TableHead>
                  <TableHead className="w-40 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-3">Chuyên ngành</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">Phiên bản</TableHead>
                  <TableHead className="w-36 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-3">Trạng thái</TableHead>
                  <TableHead className="w-16 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider py-3 px-2">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100">
                {!items.length && (
                  <TableRow><TableCell colSpan={6} className="text-center py-12 text-slate-500">Không tìm thấy ca bệnh.</TableCell></TableRow>
                )}
                {items.map((item, index) => (
                  <TableRow
                    key={item.id}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                    onClick={() => openRecord(item.id, 'view')}
                  >
                    <TableCell className="w-14 text-center align-middle py-3.5 px-2 text-sm text-slate-400 font-mono">
                      {(page - 1) * pageSize + index + 1}
                    </TableCell>
                    <TableCell className="align-middle py-3.5 px-4 whitespace-normal">
                      <p className="text-sm text-slate-800 leading-snug break-words group-hover:text-[#0A3268] transition-colors">{item.title}</p>
                    </TableCell>
                    <TableCell className="w-40 text-center align-middle py-3.5 px-3 text-xs text-slate-600 whitespace-normal">
                      {item.specialty}
                    </TableCell>
                    <TableCell className="w-24 text-xs font-mono text-center align-middle py-3.5 px-2 text-slate-500">
                      v{item.version}
                    </TableCell>
                    <TableCell className="w-36 text-center align-middle py-3.5 px-3">
                      <Badge
                        variant="outline"
                        className={
                          item.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-bold rounded-none py-0.5 px-2.5'
                            : 'bg-rose-50 text-rose-700 border-rose-200 text-xs font-bold rounded-none py-0.5 px-2.5'
                        }
                      >
                        {item.is_active ? 'Hoạt động' : 'Tạm dừng'}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className="w-16 text-center align-middle py-3.5 px-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={busy}
                              className="h-8 w-8 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-none cursor-pointer"
                              aria-label="Tùy chọn thao tác"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          }
                        />
                        <DropdownMenuContent align="end" className="w-44 rounded-none border border-slate-200 shadow-md">
                          <DropdownMenuItem
                            className="cursor-pointer text-xs flex items-center gap-2 py-2"
                            onClick={() => openRecord(item.id, 'view')}
                          >
                            <Eye className="h-3.5 w-3.5 text-slate-500" />
                            <span>Xem chi tiết</span>
                          </DropdownMenuItem>

                          <DropdownMenuItem
                            className="cursor-pointer text-xs flex items-center gap-2 py-2"
                            onClick={() => openRecord(item.id, 'edit')}
                          >
                            <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                            <span>Chỉnh sửa ca bệnh</span>
                          </DropdownMenuItem>

                          <DropdownMenuItem
                            className="cursor-pointer text-xs flex items-center gap-2 py-2 text-rose-600 focus:text-rose-700"
                            onClick={() => setDeleteTarget(item)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Xóa ca bệnh</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span>Hiển thị {items.length ? (page - 1) * pageSize + 1 : 0} – {Math.min(page * pageSize, total)} trên tổng số {total} ca bệnh</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="h-8 px-2.5 rounded-none border-slate-200 text-slate-700 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer gap-1 text-xs">
                <ChevronLeft className="h-3.5 w-3.5" />Trước
              </Button>
              <span className="font-mono">{page} / {pages}</span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="h-8 px-2.5 rounded-none border-slate-200 text-slate-700 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer gap-1 text-xs">
                Sau<ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
    {/* Dialog replaced by inline full-card view */}
    <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !busy) setDeleteTarget(null); }}><AlertDialogContent className="rounded-none"><AlertDialogHeader><AlertDialogTitle>Xóa ca bệnh?</AlertDialogTitle><AlertDialogDescription>Xóa ca bệnh {deleteTarget?.code}. Bệnh án đã được sử dụng có thể không được phép xóa.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Hủy bỏ</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={(event) => { event.preventDefault(); confirmDelete(); }}>Xóa ca bệnh</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
