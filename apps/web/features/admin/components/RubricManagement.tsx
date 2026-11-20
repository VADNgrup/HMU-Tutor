"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/common/Spinner";
import { Plus, Eye, Edit2, Trash2, Search, RefreshCw, ChevronLeft, ChevronRight, Copy, CheckCircle2, Archive } from "lucide-react";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { getRubric, listRubrics, removeRubric, setRubricStatus, copyRubricVersion, type RubricDetail, type RubricSummary } from "../services/rubric.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { assessmentTypeLabels, type AssessmentType } from "../services/rubric.api";
import { RubricForm } from "./RubricForm";

export function RubricManagement() {
  const { user, loading: authLoading } = useAuth();
  const allowed = user?.role === "SYSTEM_ADMIN";
  const [items, setItems] = useState<RubricSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<{ mode: "create" | "edit" | "view"; item?: RubricDetail } | null>(null);
  const [deleting, setDeleting] = useState<RubricSummary | null>(null);
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true); setError("");
      try {
        const query = new URLSearchParams({ limit: String(pageSize), offset: String((page - 1) * pageSize) });
        if (search.trim()) query.set("q", search.trim());
        if (type) query.set("assessment_type", type);
        if (status) query.set("status", status);
        const response = await listRubrics(query);
        if (!cancelled) { setItems(response.items); setTotal(response.total); if (page > Math.max(1, Math.ceil(response.total / pageSize))) setPage(Math.max(1, Math.ceil(response.total / pageSize))); }
      } catch (err) { if (!cancelled) { setItems([]); setTotal(0); setError(err instanceof Error ? err.message : "Không tải được bộ tiêu chí."); } }
      finally { if (!cancelled) setLoading(false); }
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [allowed, page, search, type, status, revision]);
  async function openItem(id: string, mode: "view" | "edit") {
    setBusy(true);
    try { setModal({ mode, item: await getRubric(id) }); }
    catch (err) { notifyAdminError(err, "Không tải được chi tiết bộ tiêu chí"); }
    finally { setBusy(false); }
  }
  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try { await removeRubric(deleting.id); setDeleting(null); setRevision(v => v + 1); notifyAdminSuccess("Đã xóa bộ tiêu chí"); }
    catch (err) { notifyAdminError(err, "Không thể xóa bộ tiêu chí"); }
    finally { setBusy(false); }
  }
  async function changeStatus(item: RubricSummary, status: RubricSummary["status"]) {
    setBusy(true);
    try {
      await setRubricStatus(item.id, status);
      setRevision(v => v + 1);
      notifyAdminSuccess(status === "PUBLISHED" ? "Đã ban hành bộ tiêu chí" : "Đã lưu trữ bộ tiêu chí");
    } catch (err) { notifyAdminError(err, "Không thể cập nhật trạng thái bộ tiêu chí"); }
    finally { setBusy(false); }
  }
  async function openCopy(source: RubricSummary) {
    setBusy(true);
    try {
      const item = await copyRubricVersion(source.id);
      setItems(previous => [item, ...previous.filter(row => row.id !== item.id)].slice(0, pageSize));
      setTotal(previous => previous + 1);
      setPage(1);
      setStatus("");
      setRevision(value => value + 1);
      setModal({ mode: "edit", item });
      notifyAdminSuccess("Nhân bản bộ tiêu chí thành công", `Đã tạo phiên bản v${item.version}`);
    } catch (err) { notifyAdminError(err, "Không thể nhân bản bộ tiêu chí"); }
    finally { setBusy(false); }
  }
  function action(label: string, Icon: typeof Eye, onClick: () => void, color = "text-slate-500 hover:text-[#0A3268] hover:bg-slate-100") {
    return <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon" disabled={busy} aria-label={label} onClick={onClick} className={`h-8 w-8 ${color} rounded-none cursor-pointer disabled:opacity-40`}><Icon className="h-4 w-4" /></Button>} /><TooltipContent side="top">{label}</TooltipContent></Tooltip>;
  }
  if (authLoading) return <Spinner text="Đang xác thực..." />;
  if (!allowed) return <p role="alert" className="p-6 text-sm text-slate-600">Quản lý bộ tiêu chí chỉ dành cho quản trị viên hệ thống.</p>;
  return <TooltipProvider delay={100}><div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Quản lý Bộ tiêu chí</h1><p className="mt-1 text-sm text-slate-500">Bộ tiêu chí lượng giá năng lực lâm sàng Mini-CEX, CBD và DOPS.</p></div><div className="flex gap-2"><Button variant="outline" className="rounded-none h-11 px-5 text-sm font-semibold gap-2 border-slate-200 cursor-pointer hover:bg-slate-50" disabled={busy || loading} onClick={() => setRevision(v => v + 1)}><RefreshCw className="h-4 w-4" />Làm mới</Button><Button className="bg-[#0A3268] hover:bg-blue-800 text-white rounded-none h-11 px-5 font-bold text-sm shadow-sm gap-2 shrink-0 cursor-pointer" disabled={busy} onClick={() => setModal({ mode: "create" })}><Plus className="h-4 w-4" />Thêm bộ tiêu chí</Button></div></div>
    <Card className="rounded-none border-slate-200/80 bg-white shadow-xs p-4"><div className="flex flex-col gap-3 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><Input aria-label="Tìm bộ tiêu chí" placeholder="Tìm theo mã hoặc tên bộ tiêu chí..." className="pl-10 h-10 rounded-none text-xs border-slate-200 focus-visible:ring-[#0A3268]" value={search} onChange={e => { setSearch(e.target.value); setPage(1); setLoading(true); }} /></div><select aria-label="Loại đánh giá" className="border border-slate-200 p-2 text-sm" value={type} onChange={e => { setType(e.target.value); setPage(1); setLoading(true); }}><option value="">Tất cả loại đánh giá</option>{["MINI_CEX", "CBD", "DOPS"].map(t => <option key={t} value={t}>{assessmentTypeLabels[t as AssessmentType]}</option>)}</select><select aria-label="Trạng thái phát hành" className="border border-slate-200 p-2 text-sm" value={status} onChange={e => { setStatus(e.target.value); setPage(1); setLoading(true); }}><option value="">Tất cả trạng thái</option><option value="DRAFT">Bản nháp</option><option value="PUBLISHED">Đã ban hành</option><option value="ARCHIVED">Đã lưu trữ</option></select></div></Card>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {loading ? <div className="flex justify-center py-20"><Spinner text="Đang tải bộ tiêu chí..." /></div> : <Card className="overflow-hidden rounded-none border-slate-200 shadow-none"><div className="overflow-x-auto"><Table><TableHeader className="bg-slate-50 border-b border-slate-200"><TableRow>{["STT", "Mã bộ tiêu chí", "Tên bộ tiêu chí", "Loại đánh giá", "Phiên bản", "Trạng thái", "Thao tác"].map(h => <TableHead key={h} className="px-3 py-3 text-xs font-bold uppercase tracking-wider text-slate-700">{h}</TableHead>)}</TableRow></TableHeader><TableBody>
      {!items.length && <TableRow><TableCell colSpan={7} className="py-12 text-center text-slate-500">Không tìm thấy bộ tiêu chí.</TableCell></TableRow>}
      {items.map((item, i) => <TableRow key={item.id} className="hover:bg-slate-50/70 transition-colors"><TableCell className="w-14 text-center align-middle py-3 px-2 text-xs font-semibold text-slate-600 font-mono">{(page - 1) * pageSize + i + 1}</TableCell><TableCell className="w-60 font-mono text-xs font-bold text-[#0A3268] align-middle py-3 px-3 break-all">{item.code}</TableCell><TableCell className="min-w-48 whitespace-normal font-medium">{item.name}</TableCell><TableCell>{assessmentTypeLabels[item.assessment_type]}</TableCell><TableCell className="w-20 text-xs font-mono text-center align-middle py-3 px-2 font-bold text-slate-700">v{item.version}</TableCell><TableCell><div className="flex flex-wrap gap-1"><Badge variant="outline" className={item.status === "PUBLISHED" ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-bold rounded-none py-0.5 px-2.5" : item.status === "DRAFT" ? "bg-amber-50 text-amber-700 border-amber-200 text-xs font-bold rounded-none py-0.5 px-2.5" : "text-slate-500 text-xs font-medium rounded-none py-0.5 px-2.5"}>{item.status === "DRAFT" ? "Bản nháp" : item.status === "PUBLISHED" ? "Đã phát hành" : "Lưu trữ"}</Badge></div></TableCell><TableCell><div className="flex items-center justify-center gap-1">
        {action("Chỉnh sửa bộ tiêu chí", Edit2, () => item.status === "DRAFT" ? openItem(item.id, "edit") : openCopy(item))}
        {action("Xem chi tiết bộ tiêu chí", Eye, () => openItem(item.id, "view"))}
        {action("Tạo bản sao", Copy, () => openCopy(item))}
        {item.status === "DRAFT" ? <>
          {action("Ban hành bộ tiêu chí", CheckCircle2, () => changeStatus(item, "PUBLISHED"), "text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50")}
          {action("Xóa bộ tiêu chí nháp", Trash2, () => setDeleting(item), "text-slate-400 hover:text-rose-600 hover:bg-rose-50")}
        </> : item.status === "PUBLISHED" ? action("Lưu trữ bộ tiêu chí", Archive, () => changeStatus(item, "ARCHIVED"), "text-slate-500 hover:text-amber-700 hover:bg-amber-50") : action("Ban hành lại bộ tiêu chí", CheckCircle2, () => changeStatus(item, "PUBLISHED"), "text-slate-500 hover:text-emerald-700 hover:bg-emerald-50")}
      </div></TableCell></TableRow>)}
    </TableBody></Table></div><div className="flex flex-wrap items-center justify-between gap-3 border-t bg-slate-50 px-5 py-4 text-sm"><span>Hiển thị {items.length ? (page - 1) * pageSize + 1 : 0} – {Math.min(page * pageSize, total)} trên tổng số {total} bộ tiêu chí</span><div className="flex items-center gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => { setPage(p => p - 1); setLoading(true); }}><ChevronLeft className="h-4 w-4" />Trước</Button><span>{page} / {pages}</span><Button variant="outline" disabled={page >= pages} onClick={() => { setPage(p => p + 1); setLoading(true); }}>Sau<ChevronRight className="h-4 w-4" /></Button></div></div></Card>}
    <Dialog open={!!modal} onOpenChange={open => { if (!open) setModal(null); }}><DialogContent style={{ width: "95vw", maxWidth: 1152 }} className="w-[95vw] max-w-[95vw] sm:max-w-4xl lg:max-w-5xl xl:max-w-6xl max-h-[90vh] overflow-y-auto rounded-none bg-white p-6 sm:p-8"><DialogHeader><DialogTitle>{modal?.mode === "view" ? "Chi tiết bộ tiêu chí" : modal?.mode === "edit" ? "Chỉnh sửa bộ tiêu chí" : "Thêm bộ tiêu chí mới"}</DialogTitle><DialogDescription>Thiết lập tiêu chí, trọng số, mức đánh giá và bằng chứng. Chỉ bản nháp chưa sử dụng được phép sửa hoặc xóa.</DialogDescription></DialogHeader>{modal && <RubricForm key={`${modal.mode}-${modal.item?.id ?? 'new'}`} item={modal.item} readOnly={modal.mode === "view"} onClose={() => setModal(null)} onSaved={() => { setModal(null); setRevision(v => v + 1); }} />}</DialogContent></Dialog>
    <AlertDialog open={!!deleting} onOpenChange={open => { if (!open && !busy) setDeleting(null); }}><AlertDialogContent className="rounded-none"><AlertDialogHeader><AlertDialogTitle>Xóa bộ tiêu chí?</AlertDialogTitle><AlertDialogDescription>Xóa bộ tiêu chí {deleting?.code}, phiên bản {deleting?.version}. Bộ tiêu chí đã được sử dụng trong phiên đánh giá không thể xóa.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Hủy bỏ</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); confirmDelete(); }}>{busy ? "Đang xóa..." : "Xóa bộ tiêu chí"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div></TooltipProvider>;
}
