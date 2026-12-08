"use client";
import React, { useEffect, useState } from "react";
import { ClipboardList, MoreHorizontal, Pause, Pencil, Play, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { deleteExam, fetchExams, setExamStatus } from "../services/studio.api";
import type { CatalogStation, ExamPage, OsceExam, SpecialtyItem, StationBankItem, StationKind } from "../types/studio.types";
import { Problem } from "./StationAuthoringFields";
import { ExamEditor } from "./ExamEditor";

const filterClass = "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const kindNames: Record<StationKind, string> = {THEORY: "Lý thuyết", PATIENT_INTERVIEW: "Phỏng vấn", VIDEO_CHECKPOINT: "Video", CLINICAL_3D: "2D/3D"};

export function ExamManagementTable({banks, specialties, onDirtyChange, onPreview3D}: {
  banks: StationBankItem[]; specialties: SpecialtyItem[]; onDirtyChange: (dirty: boolean) => void;
  onPreview3D: (item: CatalogStation) => void;
}) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [filters, setFilters] = useState({specialty_code: "", status: "", q: "", page: 1});
  const [search, setSearch] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{key: string; data?: ExamPage; error?: unknown} | null>(null);
  const [editing, setEditing] = useState<OsceExam | "new" | null>(null);
  const [error, setError] = useState<unknown>(null); const [busy, setBusy] = useState(false);
  const showingEditor = Boolean(editing);
  const requestKey = JSON.stringify({filters: {...filters, q: search}, refresh});
  useEffect(() => {
    const timer = setTimeout(() => setSearch(filters.q), 250);
    return () => clearTimeout(timer);
  }, [filters.q]);
  useEffect(() => {
    if (showingEditor || search !== filters.q) return;
    let live = true;
    const controller = new AbortController();
    fetchExams(JSON.parse(requestKey).filters, controller.signal).then(data => {if (live) setResult({key: requestKey, data});})
      .catch(error => {if (live) setResult({key: requestKey, error});});
    return () => {live = false; controller.abort();};
  }, [requestKey, showingEditor, search, filters.q]);
  async function action(exam: OsceExam, remove: boolean) {
    if (busy) return;
    if (remove && !(await confirm({title: "Xác nhận xóa đề", description: "Xóa đề này? Các trạm nguồn và lượt thi đã có được giữ.", confirmLabel: "Xóa đề", destructive: true}))) return;
    setBusy(true); setError(null);
    try {if (remove) await deleteExam(exam); else await setExamStatus(exam, exam.status === "ACTIVE" ? "INACTIVE" : "ACTIVE");}
    catch (error) {setError(error);} finally {setBusy(false); setRefresh(value => value + 1);}
  }
  if (editing) return <ExamEditor initial={editing === "new" ? null : editing} banks={banks} specialties={specialties} onDirtyChange={onDirtyChange} onSaved={() => setRefresh(value => value + 1)} onCancel={() => {setEditing(null); setRefresh(value => value + 1);}} onPreview3D={onPreview3D} />;
  const settled = result?.key === requestKey && search === filters.q; const data = settled ? result?.data : undefined;
  const pages = Math.max(1, Math.ceil((data?.total || 0) / (data?.page_size || 20)));
  return <section className="space-y-4">{confirmationDialog}
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2.5"><h2 className="text-lg font-semibold text-slate-900">Đề OSCE</h2>{data && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">{data.total} đề</span>}</div><div className="flex items-center gap-2"><Button variant="ghost" size="icon" aria-label="Làm mới danh sách đề" title="Làm mới danh sách đề" disabled={!settled || busy} onClick={() => setRefresh(value => value + 1)}><RefreshCw className={`size-4 ${!settled ? "animate-spin" : ""}`} aria-hidden="true" /></Button><Button className="bg-[#0A3268] text-white hover:bg-blue-800" onClick={() => setEditing("new")}><Plus className="size-4" aria-hidden="true" />Tạo đề nhiều trạm</Button></div></div>
    <Problem error={error} />
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="grid gap-3 border-b border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Tìm đề<div className="relative"><Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input className={`${filterClass} pl-9`} placeholder="Tìm theo tên đề" value={filters.q} onChange={e => setFilters({...filters, q: e.target.value, page: 1})} /></div></label>
        <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Chuyên ngành<select className={filterClass} value={filters.specialty_code} onChange={e => setFilters({...filters, specialty_code: e.target.value, page: 1})}><option value="">Tất cả chuyên ngành</option>{specialties.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
        <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Trạng thái đề<select className={filterClass} value={filters.status} onChange={e => setFilters({...filters, status: e.target.value, page: 1})}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Bản nháp / Tạm dừng</option></select></label>
      </div>
      {!settled ? <div role="status" className="space-y-5 p-5"><span className="sr-only">Đang tải đề…</span>{[0, 1, 2].map(row => <div key={row} aria-hidden="true" className="animate-pulse space-y-2"><div className="h-4 w-2/5 rounded bg-slate-100" /><div className="h-3 w-3/5 rounded bg-slate-100" /></div>)}</div>
        : result?.error ? <div className="space-y-3 p-5"><Problem error={result.error} /><Button variant="outline" onClick={() => setRefresh(value => value + 1)}>Tải lại danh sách đề</Button></div>
        : data?.items.length === 0 ? <div className="flex flex-col items-center gap-3 p-10 text-center"><ClipboardList className="size-8 text-slate-300" aria-hidden="true" /><p className="text-sm font-medium text-slate-700">Chưa có đề phù hợp</p><p className="text-xs text-slate-500">Tạo đề mới hoặc điều chỉnh bộ lọc để xem các đề đã lưu.</p></div>
        : <>
          <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_150px_130px_140px] gap-4 border-b border-slate-100 bg-slate-50/50 px-4 py-3 text-xs font-medium text-slate-500 md:grid"><span>Đề ôn luyện</span><span>Chuyên ngành</span><span>Trạng thái</span><span className="text-right">Thao tác</span></div>
          <ul className="divide-y divide-slate-100" aria-label="Danh sách đề OSCE">{data?.items.map(exam => {
            const definition = exam.published || exam.draft;
            const title = exam.draft.title || exam.published?.title || "Đề chưa đặt tên";
            const specialty = specialties.find(s => s.code === definition.specialty_code);
            const kinds = [...new Set(definition.positions.map(p => p.station_type).filter((kind): kind is StationKind => Boolean(kind)))];
            const changed = Boolean(exam.published && JSON.stringify(exam.draft) !== JSON.stringify(exam.published));
            return <li key={exam.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 p-4 transition-colors hover:bg-slate-50/60 md:grid-cols-[minmax(0,1fr)_150px_130px_140px]">
              <div className="col-span-2 min-w-0 space-y-1.5 md:col-span-1"><h3 className="break-words text-sm font-semibold text-slate-900">{title}</h3><p className="text-xs leading-5 text-slate-500">{definition.positions.length} trạm{kinds.length > 0 ? ` · ${kinds.map(kind => kindNames[kind]).join(" · ")}` : " · Chưa chọn loại trạm"}</p>{changed && <p className="text-xs text-amber-700">Có thay đổi trong bản nháp</p>}</div>
              <p className="min-w-0 text-xs leading-5 text-slate-600">{specialty?.name || (definition.specialty_code ? "Chuyên ngành không còn trong danh mục" : "Chưa chọn chuyên ngành")}</p>
              <span className={`w-fit rounded-md px-2 py-1 text-[11px] font-medium ${!exam.published ? "bg-slate-100 text-slate-600" : exam.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{!exam.published ? "Bản nháp" : exam.status === "ACTIVE" ? "Đang hoạt động" : "Tạm dừng"}</span>
              <div className="col-span-2 flex items-center justify-end gap-2 md:col-span-1"><Button size="sm" variant="outline" disabled={busy} onClick={() => {setError(null); setEditing(exam);}}><Pencil className="size-3.5" aria-hidden="true" />Sửa đề</Button>
                <DropdownMenu><DropdownMenuTrigger render={<Button size="icon-sm" variant="ghost" disabled={busy} aria-label={`Thao tác đề ${title}`} title="Thao tác đề"><MoreHorizontal className="size-4" aria-hidden="true" /></Button>} />
                  <DropdownMenuContent align="end" className="w-44 border border-slate-200"><DropdownMenuItem disabled={busy || !exam.published} onClick={() => void action(exam, false)}>{exam.status === "ACTIVE" ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}{exam.status === "ACTIVE" ? "Tạm dừng đề" : "Kích hoạt đề"}</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" disabled={busy} onClick={() => void action(exam, true)}><Trash2 className="size-4" aria-hidden="true" />Xóa đề</DropdownMenuItem></DropdownMenuContent>
                </DropdownMenu>
              </div>
            </li>;
          })}</ul>
        </>}
      {settled && data && pages > 1 && <nav aria-label="Phân trang đề OSCE" className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3"><span className="text-xs text-slate-500">Trang {filters.page} / {pages}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={filters.page <= 1} onClick={() => setFilters({...filters, page: filters.page - 1})}>Trang trước</Button><Button size="sm" variant="outline" disabled={filters.page >= pages} onClick={() => setFilters({...filters, page: filters.page + 1})}>Trang sau</Button></div></nav>}
    </div>
  </section>;
}
