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
import { Plus, Eye, Edit2, Trash2, Search, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";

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
    return () => { cancelled = true; };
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

  return <div className="space-y-6">
    <Card className="rounded-none border-slate-200/80 bg-white shadow-xs p-4">
      <div className="relative w-full"><Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" /><Input placeholder="Tìm kiếm ca bệnh theo mã ca bệnh hoặc tiêu đề..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="pl-10 h-10 rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]" /></div>
    </Card>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {loading ? <div className="py-20 flex justify-center"><Spinner text="Đang tải ca bệnh..." /></div> : <TooltipProvider delay={100}><Card className="rounded-none border-slate-200 bg-white shadow-none overflow-hidden">
      <div className="overflow-x-auto"><Table className="w-full">
        <colgroup><col className="w-14" /><col className="w-60" /><col /><col className="w-32" /><col className="w-20" /><col className="w-36" /><col className="w-32" /></colgroup>
        <TableHeader className="bg-slate-50 border-b border-slate-200"><TableRow className="hover:bg-transparent">
        <TableHead className="w-14 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">STT</TableHead>
        <TableHead className="w-60 text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-3">Mã ca bệnh</TableHead>
        <TableHead className="text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-3">Tiêu đề ca lâm sàng</TableHead>
        <TableHead className="w-32 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">Chuyên ngành</TableHead>
        <TableHead className="w-20 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">Phiên bản</TableHead>
        <TableHead className="w-36 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">Trạng thái</TableHead>
        <TableHead className="w-32 text-center text-xs font-bold text-slate-700 uppercase tracking-wider py-3 px-2">Thao tác</TableHead>
      </TableRow></TableHeader><TableBody className="divide-y divide-slate-100">
        {!items.length && <TableRow><TableCell colSpan={7} className="text-center py-12 text-slate-500">Không tìm thấy ca bệnh.</TableCell></TableRow>}
        {items.map((item, index) => <TableRow key={item.id} className="hover:bg-slate-50/70 transition-colors">
          <TableCell className="w-14 text-center align-middle py-3 px-2 text-xs font-semibold text-slate-600 font-mono">{(page - 1) * pageSize + index + 1}</TableCell>
          <TableCell className="w-60 font-mono text-xs font-bold text-[#0A3268] align-middle py-3 px-3 break-all">{item.code}</TableCell>
          <TableCell className="align-middle py-3 px-3 whitespace-normal"><p className="text-sm font-medium text-slate-900 leading-snug break-words">{item.title}</p></TableCell>
          <TableCell className="w-32 text-center align-middle py-3 px-2 text-xs font-semibold text-slate-700 whitespace-normal">{item.specialty}</TableCell>
          <TableCell className="w-20 text-xs font-mono text-center align-middle py-3 px-2 font-bold text-slate-700">v{item.version}</TableCell>
          <TableCell className="w-36 text-center align-middle py-3 px-2"><Badge variant={item.is_active ? 'default' : 'outline'} className={item.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-bold rounded-none py-0.5 px-2.5' : 'bg-rose-50 text-rose-700 border-rose-200 text-xs font-bold rounded-none py-0.5 px-2.5'}>{item.is_active ? 'Hoạt động' : 'Tạm dừng'}</Badge></TableCell>
          <TableCell className="w-32 text-center align-middle py-3 px-2"><div className="flex items-center justify-center gap-1">
            <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon" disabled={busy} aria-label="Chỉnh sửa ca bệnh" className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer" onClick={() => openRecord(item.id, 'edit')}><Edit2 className="h-4 w-4" /></Button>} /><TooltipContent side="top">Chỉnh sửa ca bệnh</TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon" disabled={busy} aria-label="Xem chi tiết ca bệnh" className="h-8 w-8 text-slate-500 hover:text-[#0A3268] hover:bg-slate-100 rounded-none cursor-pointer" onClick={() => openRecord(item.id, 'view')}><Eye className="h-4 w-4" /></Button>} /><TooltipContent side="top">Xem chi tiết ca bệnh</TooltipContent></Tooltip>
            <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon" disabled={busy} aria-label="Xóa ca bệnh" className="h-8 w-8 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-none cursor-pointer disabled:opacity-40" onClick={() => setDeleteTarget(item)}><Trash2 className="h-4 w-4" /></Button>} /><TooltipContent side="top">Xóa ca bệnh</TooltipContent></Tooltip>
          </div></TableCell>
        </TableRow>)}
      </TableBody></Table></div>
      <div className="px-5 py-4 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
        <span className="text-slate-600 font-medium">Hiển thị <span className="font-bold text-slate-900">{items.length ? (page - 1) * pageSize + 1 : 0}</span> – <span className="font-bold text-slate-900">{Math.min(page * pageSize, total)}</span> trên tổng số <span className="font-bold text-slate-900">{total}</span> ca bệnh</span>
        <div className="flex items-center gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="h-9 px-3 rounded-none border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer gap-1.5 text-xs font-semibold"><ChevronLeft className="h-4 w-4" />Trước</Button><span className="flex items-center px-2 font-mono font-bold text-slate-800 text-sm">{page} / {pages}</span><Button variant="outline" disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="h-9 px-3 rounded-none border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer gap-1.5 text-xs font-semibold">Sau<ChevronRight className="h-4 w-4" /></Button></div>
      </div>
    </Card></TooltipProvider>}
    <Dialog open={!!modal} onOpenChange={(open) => { if (!open) setModal(null); }}><DialogContent className="sm:max-w-4xl lg:max-w-5xl w-[95vw] max-h-[90vh] overflow-y-auto rounded-none p-6 sm:p-8 bg-white">
      <DialogHeader><DialogTitle>{modal?.mode === 'view' ? 'Chi tiết ca bệnh' : modal?.mode === 'edit' ? 'Chỉnh sửa ca bệnh' : 'Thêm ca bệnh mới'}</DialogTitle><DialogDescription>Thông tin bệnh án, bệnh sử và diễn biến lâm sàng.</DialogDescription></DialogHeader>
      {modal && <MedicalRecordForm key={`${modal.mode}-${modal.item?.id || 'new'}`} item={modal.item} readOnly={modal.mode === 'view'} onClose={() => setModal(null)} onSaved={() => { setModal(null); setRevision((value) => value + 1); }} />}
    </DialogContent></Dialog>
    <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !busy) setDeleteTarget(null); }}><AlertDialogContent className="rounded-none"><AlertDialogHeader><AlertDialogTitle>Xóa ca bệnh?</AlertDialogTitle><AlertDialogDescription>Xóa ca bệnh {deleteTarget?.code}. Bệnh án đã được sử dụng có thể không được phép xóa.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Hủy bỏ</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={(event) => { event.preventDefault(); confirmDelete(); }}>Xóa ca bệnh</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
