"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, ClipboardList, Pause, Pencil, Play, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { deleteExam, fetchExams, setExamStatus } from "../services/studio.api";
import type { CatalogStation, ExamPage, OsceExam, SpecialtyItem, StationBankItem, StationKind } from "../types/studio.types";
import { Problem } from "./StationAuthoringFields";
import { ExamEditor } from "./ExamEditor";
import { CatalogPagination, CatalogViewToggle, SpecialtyLabel, STUDIO_PAGE_SIZE, studioButtonClass, studioInputClass } from "./StudioCatalogControls";

export interface ExamFilters {specialty_code: string; status: string; q: string; page: number; view: "grid" | "list"}
const kindNames: Record<StationKind, string> = {THEORY: "Lý thuyết", PATIENT_INTERVIEW: "Phỏng vấn", VIDEO_CHECKPOINT: "Video", CLINICAL_3D: "2D/3D"};

function examSummary(exam: OsceExam, specialties: SpecialtyItem[]) {
  const definition = exam.published || exam.draft;
  const specialty = specialties.find(item => item.code === definition.specialty_code);
  const kinds = (Object.keys(kindNames) as StationKind[]).map(kind => ({kind, count: definition.positions.filter(position => position.station_type === kind).length})).filter(item => item.count);
  const fixed = definition.positions.filter(position => position.selection_mode === "FIXED").length;
  return {
    definition, title: definition.title || "Đề chưa đặt tên", specialty,
    specialtyName: specialty?.name || (definition.specialty_code ? "Chuyên ngành không còn trong danh mục" : "Chưa chọn chuyên ngành"),
    kinds, fixed, random: definition.positions.length - fixed,
    changed: Boolean(exam.published && JSON.stringify(exam.draft) !== JSON.stringify(exam.published)),
  };
}

function ExamStatus({exam}: {exam: OsceExam}) {
  return <span className={`inline-flex shrink-0 border px-2 py-0.5 text-[10px] font-semibold leading-4 ${!exam.published ? "border-slate-200 bg-slate-50 text-slate-600" : exam.status === "ACTIVE" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
    {!exam.published ? "Bản nháp" : exam.status === "ACTIVE" ? "Đang hoạt động" : "Tạm dừng"}
  </span>;
}

function ExamActions({exam, title, busy, onEdit, onAction, compact = false}: {
  exam: OsceExam; title: string; busy: boolean; onEdit: () => void;
  onAction: (exam: OsceExam, remove: boolean) => Promise<void>; compact?: boolean;
}) {
  return <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "justify-end" : "w-full"}`}>
    <Button variant="outline" disabled={busy} onClick={onEdit} className={`${studioButtonClass} gap-1.5 text-[#0A3268]`}><Pencil className="size-3.5" aria-hidden="true" />Sửa đề</Button>
    <div className={`flex items-center gap-1 ${compact ? "" : "ml-auto"}`}>
      <Button variant="outline" disabled={busy || !exam.published} title={!exam.published ? "Phát hành đề trước khi kích hoạt" : undefined} onClick={() => void onAction(exam, false)} className={`${studioButtonClass} gap-1.5`}>
        {exam.status === "ACTIVE" ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}{exam.status === "ACTIVE" ? "Tạm dừng đề" : "Kích hoạt đề"}
      </Button>
      <Button variant="ghost" disabled={busy} aria-label={`Xóa đề ${title}`} title="Xóa đề" onClick={() => void onAction(exam, true)} className="size-8 rounded-none p-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="size-3.5" aria-hidden="true" /></Button>
    </div>
  </div>;
}

export function ExamManagementTable({banks, specialties, filters, onFiltersChange, onDirtyChange, onPreview3D}: {
  banks: StationBankItem[]; specialties: SpecialtyItem[]; filters: ExamFilters;
  onFiltersChange: React.Dispatch<React.SetStateAction<ExamFilters>>;
  onDirtyChange: (dirty: boolean) => void; onPreview3D: (item: CatalogStation) => void;
}) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [search, setSearch] = useState(filters.q);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{key: string; data?: ExamPage; error?: unknown} | null>(null);
  const [editing, setEditing] = useState<OsceExam | "new" | null>(null);
  const [error, setError] = useState<unknown>(null); const [busy, setBusy] = useState(false);
  const showingEditor = Boolean(editing);
  const requestKey = JSON.stringify({query: {specialty_code: filters.specialty_code, status: filters.status, q: search, page: filters.page, page_size: STUDIO_PAGE_SIZE}, refresh});
  useEffect(() => {
    const timer = setTimeout(() => setSearch(filters.q), 250);
    return () => clearTimeout(timer);
  }, [filters.q]);
  useEffect(() => {
    if (showingEditor || search !== filters.q) return;
    let live = true;
    const controller = new AbortController();
    const query = JSON.parse(requestKey).query;
    fetchExams(query, controller.signal).then(data => {
      if (!live) return;
      const lastPage = Math.max(1, Math.ceil(data.total / data.page_size));
      if (query.page > lastPage) {onFiltersChange(current => ({...current, page: lastPage})); return;}
      setResult({key: requestKey, data});
    }).catch(error => {if (live) setResult({key: requestKey, error});});
    return () => {live = false; controller.abort();};
  }, [requestKey, showingEditor, search, filters.q, onFiltersChange]);
  async function action(exam: OsceExam, remove: boolean) {
    if (busy) return;
    if (remove && !(await confirm({title: "Xác nhận xóa đề", description: "Xóa đề này? Các trạm nguồn và lượt thi đã có được giữ.", confirmLabel: "Xóa đề", destructive: true}))) return;
    setBusy(true); setError(null);
    try {if (remove) await deleteExam(exam); else await setExamStatus(exam, exam.status === "ACTIVE" ? "INACTIVE" : "ACTIVE");}
    catch (error) {setError(error);} finally {setBusy(false); setRefresh(value => value + 1);}
  }
  if (editing) return <ExamEditor initial={editing === "new" ? null : editing} banks={banks} specialties={specialties} onDirtyChange={onDirtyChange} onSaved={() => setRefresh(value => value + 1)} onCancel={() => {onDirtyChange(false); setEditing(null); setRefresh(value => value + 1);}} onPreview3D={onPreview3D} />;
  const settled = result?.key === requestKey && search === filters.q;
  const data = settled ? result?.data : undefined;
  const listView = filters.view === "list";
  const activeFilters = Boolean(filters.q || filters.specialty_code || filters.status);
  function filter(patch: Partial<ExamFilters>) {onFiltersChange(current => ({...current, ...patch, page: 1}));}
  function edit(exam: OsceExam | "new") {setError(null); setEditing(exam);}
  return <section aria-label="Danh mục đề OSCE" className="min-w-0 space-y-4">
    {confirmationDialog}<Problem error={error} />
    <div className="border border-slate-200 bg-white p-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="col-span-2 min-w-0 space-y-1.5 text-xs font-medium text-slate-500 sm:col-span-1">Tìm đề<div className="relative"><Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input aria-label="Tìm đề" className={`${studioInputClass} pl-9`} placeholder="Tìm theo tên đề" value={filters.q} onChange={event => filter({q: event.target.value})} /></div></label>
        <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Chuyên ngành<select aria-label="Chuyên ngành" className={studioInputClass} value={filters.specialty_code} onChange={event => filter({specialty_code: event.target.value})}><option value="">Tất cả chuyên ngành</option>{specialties.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
        <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Trạng thái đề<select aria-label="Trạng thái đề" className={studioInputClass} value={filters.status} onChange={event => filter({status: event.target.value})}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Bản nháp / Tạm dừng</option></select></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-3"><span className="text-sm text-slate-600">{!settled ? "Đang tải…" : `${data?.total ?? 0} đề`}</span>{activeFilters && <Button variant="ghost" className="h-8 rounded-none px-2 text-xs text-slate-500" onClick={() => onFiltersChange(current => ({specialty_code: "", status: "", q: "", page: 1, view: current.view}))}>Xóa bộ lọc</Button>}</div>
        <div className="flex flex-wrap items-center gap-2"><CatalogViewToggle value={filters.view} onChange={view => onFiltersChange(current => ({...current, view}))} /><Button variant="outline" disabled={!settled || busy} onClick={() => setRefresh(value => value + 1)} className={`${studioButtonClass} h-9 gap-1.5`}><RefreshCw className={`size-3.5 ${!settled ? "animate-spin" : ""}`} aria-hidden="true" />Làm mới</Button><Button className="h-9 gap-1.5 rounded-none bg-[#0A3268] px-3 text-xs font-semibold text-white hover:bg-blue-800" onClick={() => edit("new")}><Plus className="size-4" aria-hidden="true" />Tạo đề mới</Button></div>
      </div>
    </div>
    {!settled ? <div role="status" className="space-y-4 border border-slate-200 bg-white p-5"><span className="sr-only">Đang tải đề…</span>{[0, 1, 2].map(row => <div key={row} aria-hidden="true" className="animate-pulse space-y-2"><div className="h-4 w-2/5 bg-slate-100" /><div className="h-3 w-3/5 bg-slate-100" /></div>)}</div>
      : result?.error ? <div className="space-y-3 border border-slate-200 bg-white p-5"><Problem error={result.error} /><Button variant="outline" className={studioButtonClass} onClick={() => setRefresh(value => value + 1)}>Tải lại danh sách đề</Button></div>
      : !data?.items.length ? <div className="flex flex-col items-center gap-3 border border-slate-200 bg-white p-10 text-center"><ClipboardList className="size-8 text-slate-300" aria-hidden="true" /><p className="text-sm font-medium text-slate-700">Chưa có đề phù hợp</p><p className="text-xs text-slate-500">Tạo đề mới hoặc điều chỉnh bộ lọc để xem các đề đã lưu.</p></div>
      : listView ? <div className="overflow-x-auto border border-slate-200 bg-white"><table className="w-full min-w-[960px] table-fixed text-sm" aria-label="Danh sách đề OSCE"><colgroup><col className="w-[35%]" /><col className="w-[18%]" /><col className="w-[15%]" /><col className="w-[32%]" /></colgroup><thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500"><tr><th className="px-4 py-3">Đề thi</th><th className="px-4 py-3">Chuyên ngành</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3 text-right">Thao tác</th></tr></thead><tbody className="divide-y divide-slate-100">{data.items.map(exam => {
        const summary = examSummary(exam, specialties);
        return <tr key={exam.id} data-testid="exam-card" className="hover:bg-slate-50/60"><td className="space-y-1.5 px-4 py-3"><h3 className="break-words text-sm font-semibold text-slate-900">{summary.title}</h3><p className="text-xs leading-5 text-slate-500">{summary.definition.positions.length} trạm · {summary.fixed} cố định · {summary.random} ngẫu nhiên</p><p className="text-xs leading-5 text-slate-500">{summary.kinds.map(item => `${kindNames[item.kind]} (${item.count})`).join(" · ") || "Chưa chọn loại trạm"}</p>{summary.changed && <p className="text-xs text-amber-700">Có thay đổi chưa phát hành</p>}</td><td className="px-4 py-3"><SpecialtyLabel name={summary.specialtyName} code={summary.specialty?.code} /></td><td className="px-4 py-3"><ExamStatus exam={exam} /></td><td className="px-4 py-3"><ExamActions exam={exam} title={summary.title} busy={busy} onEdit={() => edit(exam)} onAction={action} compact /></td></tr>;
      })}</tbody></table></div>
      : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.items.map(exam => {
        const summary = examSummary(exam, specialties);
        return <article key={exam.id} data-testid="exam-card" className="flex min-w-0 flex-col border border-slate-200 bg-white transition-colors hover:border-[#0A3268]/50">
          <div className="flex items-start justify-between gap-3 px-4 pt-4"><SpecialtyLabel name={summary.specialtyName} code={summary.specialty?.code} /><ExamStatus exam={exam} /></div>
          <div className="flex flex-1 flex-col gap-3 p-4"><h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5 text-slate-900" title={summary.title}>{summary.title}</h3><p className="inline-flex items-center gap-1.5 text-xs text-slate-600"><ClipboardList className="size-3.5 text-slate-400" aria-hidden="true" /><span><strong className="font-semibold text-[#0A3268]">{summary.definition.positions.length}</strong> trạm</span><span className="text-slate-300" aria-hidden="true">·</span><span>{summary.fixed} cố định · {summary.random} ngẫu nhiên</span></p><div className="flex min-h-6 flex-wrap content-start gap-1.5">{summary.kinds.map(item => <span key={item.kind} className="h-fit border border-slate-200 bg-slate-50/50 px-2 py-0.5 text-[11px] text-[#0A3268]">{kindNames[item.kind]} <span className="ml-1 text-slate-500">{item.count}</span></span>)}{!summary.kinds.length && <span className="text-xs text-slate-500">Chưa chọn loại trạm</span>}</div><div className="mt-auto min-h-4">{summary.changed && <p className="flex items-center gap-1.5 text-[11px] text-amber-700"><AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />Có thay đổi chưa phát hành</p>}</div></div>
          <div className="mt-auto flex min-h-14 items-center border-t border-slate-100 bg-slate-50/40 px-3 py-3"><ExamActions exam={exam} title={summary.title} busy={busy} onEdit={() => edit(exam)} onAction={action} /></div>
        </article>;
      })}</div>}
    {data && <CatalogPagination page={filters.page} pageSize={data.page_size} total={data.total} noun="đề" disabled={busy} onChange={page => onFiltersChange(current => ({...current, page}))} />}
  </section>;
}
