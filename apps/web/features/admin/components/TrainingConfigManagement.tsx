"use client";

import { useEffect, useState } from "react";
import { Plus, Eye, Edit2, Trash2, Copy, CheckCircle2, Archive, Search, RefreshCw, ChevronLeft, ChevronRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { Spinner } from "@/components/common/Spinner";
import { listTrainingItems, getTrainingItem, deleteTrainingItem, allTrainingItems, saveTrainingItem, trainingContent, type TrainingKind, type TrainingItem } from "../services/training.api";
import { copyTrainingTreeVersion, updateContentStatus, fetchAdminSpecialties } from "../services/admin.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import { TrainingConfigForm } from "./TrainingConfigForm";

const labels = { framework: "Khung năng lực BSNT", curriculum: "Khung chương trình BSNT", topic: "Chủ đề đào tạo" };
const statuses = { DRAFT: "Bản nháp", PUBLISHED: "Đã ban hành", ARCHIVED: "Đã lưu trữ" };
export function TrainingConfigManagement({ kind, onChanged }: { kind: TrainingKind; onChanged?: () => void }) {
  const [items, setItems] = useState<TrainingItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [specialties, setSpecialties] = useState<{ code: string; name: string }[]>([]);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<{ mode: "create" | "view" | "edit"; item?: TrainingItem } | null>(null);
  const [deleting, setDeleting] = useState<TrainingItem | null>(null);
  const [manageTopics, setManageTopics] = useState(false);
  const [topicRevision, setTopicRevision] = useState(0);
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (kind !== "topic") return;
    let cancelled = false;
    fetchAdminSpecialties().then(items => { if (!cancelled) setSpecialties(items); })
      .catch(err => { if (!cancelled) notifyAdminError(err, "Không tải được bộ lọc chuyên ngành"); });
    return () => { cancelled = true; };
  }, [kind]);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true); setError("");
      try {
        const query = new URLSearchParams({ q: search, limit: String(pageSize), offset: String((page - 1) * pageSize) });
        if (kind === "topic" && specialty) query.set("specialty_code", specialty);
        const result = await listTrainingItems(kind, query);
        if (!cancelled) { setItems(result.items); setTotal(result.total); const last = Math.max(1, Math.ceil(result.total / pageSize)); if (page > last) setPage(last); }
      } catch (err) { if (!cancelled) { setItems([]); setTotal(0); setError(err instanceof Error ? err.message : "Không tải được danh sách cấu hình."); } }
      finally { if (!cancelled) setLoading(false); }
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [kind, page, search, specialty, revision]);
  function changed() { setRevision(value => value + 1); onChanged?.(); }
  async function openItem(item: TrainingItem, mode: "view" | "edit") {
    if (mode === "edit" && "status" in item && item.status !== "DRAFT") { await copyItem(item); return; }
    setBusy(true);
    try { setModal({ mode, item: await getTrainingItem(kind, item.id) }); }
    catch (err) { notifyAdminError(err, "Không tải được chi tiết cấu hình"); }
    finally { setBusy(false); }
  }
  async function copyItem(item: TrainingItem) {
    setBusy(true);
    try {
      let copy: TrainingItem;
      if (kind === "curriculum") {
        const source = await getTrainingItem(kind, item.id);
        const content = trainingContent(source);
        if (!("courses" in content)) throw new Error("Cấu hình chương trình không hợp lệ.");
        const versions = await allTrainingItems(kind, { q: source.code });
        const version = Math.max(content.version, ...versions.filter(row => row.code === source.code && "version" in row).map(row => "version" in row ? row.version : 0)) + 1;
        copy = await saveTrainingItem(kind, { ...content, version });
      } else {
        let payload = {};
        if (kind === "topic") {
          const siblings = await allTrainingItems(kind, { q: item.code });
          let number = 1;
          while (siblings.some(row => row.code === `${item.code}-COPY-${number}`)) number += 1;
          payload = { code: `${item.code}-COPY-${number}` };
        }
        const result = await copyTrainingTreeVersion(kind, item.id, payload);
        copy = await getTrainingItem(kind, (result as { id: string }).id);
      }
      setPage(1); setSearch(""); setItems(previous => [copy, ...previous].slice(0, pageSize)); setTotal(value => value + 1);
      setModal({ mode: "edit", item: copy }); changed(); notifyAdminSuccess("Đã tạo bản sao cấu hình");
    } catch (err) { notifyAdminError(err, "Không thể tạo bản sao"); }
    finally { setBusy(false); }
  }
  async function setStatus(item: TrainingItem) {
    if (kind === "curriculum" || !("status" in item)) return;
    setBusy(true);
    try { await updateContentStatus(kind, item.id, item.status === "PUBLISHED" ? "ARCHIVED" : "PUBLISHED"); changed(); notifyAdminSuccess("Đã cập nhật trạng thái cấu hình"); }
    catch (err) { notifyAdminError(err, "Không thể cập nhật trạng thái"); }
    finally { setBusy(false); }
  }
  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      if (kind === "topic") {
        const curricula = await allTrainingItems("curriculum");
        if (curricula.some(item => "courses" in item && item.courses.some(course => course.topic_codes.includes(deleting.code)))) {
          throw new Error("Chủ đề đang được sử dụng trong chương trình đào tạo. Hãy gỡ chủ đề khỏi học phần và lưu chương trình trước khi xóa.");
        }
      }
      await deleteTrainingItem(kind, deleting.id); setDeleting(null); changed(); notifyAdminSuccess("Đã xóa cấu hình");
    }
    catch (err) { notifyAdminError(err, "Không thể xóa cấu hình"); }
    finally { setBusy(false); }
  }
  function action(label: string, Icon: typeof Eye, onClick: () => void, color = "text-slate-500 hover:text-[#0A3268] hover:bg-slate-100") {
    return <Tooltip><TooltipTrigger render={<Button variant="ghost" size="icon" aria-label={label} disabled={busy} onClick={onClick} className={`h-8 w-8 rounded-none cursor-pointer ${color}`}><Icon className="h-4 w-4" /></Button>} /><TooltipContent>{label}</TooltipContent></Tooltip>;
  }
  return <TooltipProvider delay={100}><div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><h2 className="text-xl font-extrabold tracking-tight text-slate-900">{labels[kind]}</h2><p className="mt-1 text-sm text-slate-500">{kind === "framework" ? "Quản lý khung năng lực, miền năng lực, năng lực và các mốc đánh giá." : kind === "curriculum" ? "Quản lý chương trình đào tạo, học phần và các chủ đề liên quan." : "Quản lý chủ đề và liên kết tới năng lực trong khung đào tạo."}</p></div><div className="flex flex-wrap items-center gap-2.5">{kind === "curriculum" && <Button variant="outline" className="h-11 rounded-none border-slate-200 px-5" onClick={() => setManageTopics(true)}><BookOpen className="h-4 w-4" />Quản lý chủ đề</Button>}<Button variant="outline" className="h-11 rounded-none border-slate-200 px-5" disabled={loading || busy} onClick={() => setRevision(value => value + 1)}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Làm mới danh sách</Button><Button className="h-11 rounded-none bg-[#0A3268] px-5 font-bold hover:bg-blue-800" disabled={busy} onClick={() => setModal({ mode: "create" })}><Plus className="h-4 w-4" />Thêm mới</Button></div></div>
    <Card className="rounded-none border-slate-200/80 bg-white p-4 shadow-xs"><div className="flex flex-col gap-3 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input className="h-10 rounded-none border-slate-200 pl-10 text-xs" aria-label="Tìm cấu hình đào tạo" placeholder="Tìm theo mã hoặc tên cấu hình..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); setLoading(true); }} /></div>{kind === "topic" && <select aria-label="Lọc chủ đề theo chuyên ngành" className="h-10 rounded-none border border-slate-200 bg-white px-3 text-xs sm:w-64" value={specialty} onChange={e => { setSpecialty(e.target.value); setPage(1); setLoading(true); }}><option value="">Tất cả chuyên ngành</option>{specialties.map(item => <option key={item.code} value={item.code}>{item.name} ({item.code})</option>)}</select>}</div></Card>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {loading ? <div className="flex justify-center py-20"><Spinner text="Đang tải cấu hình đào tạo..." /></div> : <Card className="overflow-hidden rounded-none border-slate-200 bg-white shadow-none"><div className="overflow-x-auto"><Table className="w-full"><TableHeader className="border-b border-slate-200 bg-slate-50"><TableRow>{["STT", "Mã cấu hình", "Tên cấu hình", "Chuyên ngành", "Phiên bản", "Trạng thái", "Thao tác"].map(title => <TableHead key={title} className="px-3 py-3 text-xs font-bold uppercase tracking-wider text-slate-700">{title}</TableHead>)}</TableRow></TableHeader><TableBody className="divide-y divide-slate-100">
      {!items.length && <TableRow><TableCell colSpan={7} className="py-12 text-center text-slate-500">Không tìm thấy cấu hình.</TableCell></TableRow>}
      {items.map((item, index) => <TableRow key={item.id} className="hover:bg-slate-50/70"><TableCell className="w-14 px-2 py-3 text-center font-mono text-xs font-semibold text-slate-600">{(page - 1) * pageSize + index + 1}</TableCell><TableCell className="w-60 break-all px-3 py-3 font-mono text-xs font-bold text-[#0A3268]">{item.code}</TableCell><TableCell className="min-w-52 whitespace-normal px-3 py-3 text-sm font-medium text-slate-900">{item.name}</TableCell><TableCell className="px-3 py-3 text-xs">{"major_specialty" in item ? item.major_specialty : item.specialty_code}</TableCell><TableCell className="px-3 py-3 text-center font-mono text-xs font-bold">v{"version" in item ? item.version : item.graph_version}</TableCell><TableCell className="px-2 py-3"><Badge variant="outline" className={`rounded-none text-xs ${"status" in item ? item.status === "PUBLISHED" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : item.status === "DRAFT" ? "border-amber-200 bg-amber-50 text-amber-700" : "text-slate-500" : item.is_active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "text-rose-600"}`}>{"status" in item ? statuses[item.status] : item.is_active ? "Hoạt động" : "Tạm dừng"}</Badge></TableCell><TableCell className="px-2 py-3"><div className="flex items-center justify-center gap-1">
        {action("Chỉnh sửa cấu hình", Edit2, () => openItem(item, "edit"))}{action("Xem chi tiết", Eye, () => openItem(item, "view"))}{action("Tạo bản sao", Copy, () => copyItem(item))}
        {"status" in item && action(item.status === "PUBLISHED" ? "Lưu trữ" : "Ban hành", item.status === "PUBLISHED" ? Archive : CheckCircle2, () => setStatus(item), item.status === "PUBLISHED" ? "text-slate-500 hover:bg-amber-50" : "text-emerald-600 hover:bg-emerald-50")}
        {(!("status" in item) || item.status === "DRAFT") && action("Xóa cấu hình", Trash2, () => setDeleting(item), "text-slate-400 hover:text-rose-600 hover:bg-rose-50")}
      </div></TableCell></TableRow>)}
    </TableBody></Table></div><div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-4 text-sm"><span>Hiển thị {items.length ? (page - 1) * pageSize + 1 : 0} – {Math.min(page * pageSize, total)} trên tổng số {total} cấu hình</span><div className="flex items-center gap-2"><Button variant="outline" className="h-9 rounded-none text-xs" disabled={page <= 1} onClick={() => { setPage(value => value - 1); setLoading(true); }}><ChevronLeft className="h-4 w-4" />Trước</Button><span className="font-mono font-bold">{page} / {pages}</span><Button variant="outline" className="h-9 rounded-none text-xs" disabled={page >= pages} onClick={() => { setPage(value => value + 1); setLoading(true); }}>Sau<ChevronRight className="h-4 w-4" /></Button></div></div></Card>}
    <Dialog open={!!modal} onOpenChange={open => { if (!open) setModal(null); }}><DialogContent style={{ width: "95vw", maxWidth: 1152 }} className="max-h-[90vh] overflow-y-auto rounded-none bg-white p-6 sm:p-8"><DialogHeader><DialogTitle>{modal?.mode === "view" ? "Chi tiết" : modal?.mode === "edit" ? "Chỉnh sửa" : "Thêm mới"} — {labels[kind]}</DialogTitle><DialogDescription>{kind === "framework" ? "Cấu hình miền năng lực, năng lực và các mốc đánh giá. Chỉ bản nháp được chỉnh sửa trực tiếp." : kind === "curriculum" ? "Cấu hình các học phần và chọn chủ đề trong chương trình đào tạo." : "Thông tin chủ đề, chuyên ngành và năng lực liên quan."}</DialogDescription></DialogHeader>{modal && <TrainingConfigForm key={`${modal.mode}-${modal.item?.id || 'new'}`} kind={kind} item={modal.item} readOnly={modal.mode === "view"} topicRevision={topicRevision} onManageTopics={() => setManageTopics(true)} onClose={() => setModal(null)} onSaved={() => { setModal(null); changed(); }} />}
      {kind === "curriculum" && modal && <Dialog open={manageTopics} onOpenChange={setManageTopics}><DialogContent style={{ width: "95vw", maxWidth: 1280 }} className="max-h-[90vh] overflow-y-auto rounded-none bg-white p-6"><DialogHeader><DialogTitle>Quản lý chủ đề đào tạo</DialogTitle><DialogDescription>Tạo, chỉnh sửa và quản lý các chủ đề dùng trong học phần.</DialogDescription></DialogHeader><TrainingConfigManagement kind="topic" onChanged={() => setTopicRevision(value => value + 1)} /></DialogContent></Dialog>}
    </DialogContent></Dialog>
    {kind === "curriculum" && !modal && <Dialog open={manageTopics} onOpenChange={setManageTopics}><DialogContent style={{ width: "95vw", maxWidth: 1280 }} className="max-h-[90vh] overflow-y-auto rounded-none bg-white p-6"><DialogHeader><DialogTitle>Quản lý chủ đề đào tạo</DialogTitle><DialogDescription>Tạo, chỉnh sửa và quản lý các chủ đề dùng trong học phần.</DialogDescription></DialogHeader><TrainingConfigManagement kind="topic" onChanged={() => setTopicRevision(value => value + 1)} /></DialogContent></Dialog>}
    <AlertDialog open={!!deleting} onOpenChange={open => { if (!open && !busy) setDeleting(null); }}><AlertDialogContent className="rounded-none"><AlertDialogHeader><AlertDialogTitle>Xóa cấu hình?</AlertDialogTitle><AlertDialogDescription>Xóa {deleting?.name} ({deleting?.code}). Các cấu hình đang được tham chiếu có thể không được phép xóa.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Hủy bỏ</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={event => { event.preventDefault(); void confirmDelete(); }}>{busy ? "Đang xóa..." : "Xóa cấu hình"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div></TooltipProvider>;
}
