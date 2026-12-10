"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { AlertCircle, Box, CheckCircle2, Clock3, Eye, FileText, Film, Gauge, Pause, Pencil, Play, Plus, RefreshCw, Search, Stethoscope, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { fetchStationCatalog, fetchMediaDetail, deleteSourceStation, setSourceStatus } from "@/features/osce-studio/services/studio.api";
import { STATION_LABELS } from "@/features/osce-studio/types/studio.types";
import type { CatalogPage, CatalogStation, SpecialtyItem, StationBankItem } from "@/features/osce-studio/types/studio.types";
import { durationText, Problem } from "@/features/osce-studio/builder/StationAuthoringFields";
import { CatalogPagination, CatalogViewToggle, SpecialtyLabel, STUDIO_PAGE_SIZE, studioButtonClass, studioInputClass } from "@/features/osce-studio/builder/StudioCatalogControls";

export interface StationFilters {specialty_code?: string; bank_id?: string; station_type?: string; status?: string; q?: string; page?: number; view?: "grid" | "list"}
interface Props {
  banks: StationBankItem[]; specialties: SpecialtyItem[]; filters: StationFilters;
  onFiltersChange: React.Dispatch<React.SetStateAction<StationFilters>>;
  onView: (item: CatalogStation) => void; onEdit: (item: CatalogStation) => void;
  onCreate: () => void; bankActions?: React.ReactNode; refreshTrigger?: number;
}
type ThumbnailCache = Map<string, Promise<string>>;
const kindIcon = {THEORY: FileText, PATIENT_INTERVIEW: Stethoscope, VIDEO_CHECKPOINT: Film, CLINICAL_3D: Box};

function StationThumbnail({item, cache, compact = false}: {item: CatalogStation; cache: ThumbnailCache; compact?: boolean}) {
  const id = item.preview_asset_id;
  const [media, setMedia] = useState<{id: string; url: string; failed?: boolean} | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    let pending = cache.get(id);
    if (!pending) {
      pending = fetchMediaDetail(id).then(asset => asset.preview_url);
      cache.set(id, pending);
    }
    pending.then(url => {if (live) setMedia({id, url});}).catch(() => {cache.delete(id);});
    return () => {live = false;};
  }, [id, cache]);
  const Icon = kindIcon[item.station_type];
  const url = media?.id === id && !media.failed ? media.url : "";
  return <div className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-slate-200/80 bg-[#f4f6f2] ${compact ? "h-14 w-16" : "h-40 w-full"}`} data-testid="station-thumbnail">
    {url ? <Image unoptimized fill sizes={compact ? "64px" : "(min-width: 1280px) 33vw, (min-width: 768px) 50vw, 100vw"} src={url} alt={`Minh họa ${item.title}`} className="object-contain p-2" onError={() => setMedia(value => value ? {...value, failed: true} : value)} />
      : <div className="flex flex-col items-center gap-2 px-3 text-center text-[#0A3268]">
        <div className={compact ? "" : "flex size-12 items-center justify-center border border-slate-200 bg-white"}><Icon className={compact ? "size-5" : "size-6"} aria-hidden="true" /></div>
        {!compact && <span className="text-[11px] font-medium text-slate-500">{item.summary.runtime_mode === "CUSTOM_BUNDLE" ? "Gói mô phỏng 3D" : STATION_LABELS[item.station_type]}</span>}
      </div>}
  </div>;
}

function TypeBadge({item}: {item: CatalogStation}) {
  return <span className="inline-flex max-w-full border border-slate-200 bg-white/95 px-2 py-0.5 text-[10px] font-semibold leading-4 text-[#0A3268]">{STATION_LABELS[item.station_type]}</span>;
}

function StatusBadge({item}: {item: CatalogStation}) {
  return <span className={`inline-flex shrink-0 border px-2 py-0.5 text-[10px] font-semibold leading-4 ${item.status === "ACTIVE" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-white/95 text-slate-600"}`}>{item.status === "ACTIVE" ? "Đang hoạt động" : "Tạm dừng"}</span>;
}

function stationSummary(item: CatalogStation) {
  if (item.station_type === "THEORY") return `${item.summary.question_count || 0} câu hỏi`;
  if (item.station_type === "PATIENT_INTERVIEW") return `${item.summary.patient?.name || "Thiếu bệnh nhân"} · ${item.summary.rubric_count || 0} tiêu chí`;
  if (item.station_type === "VIDEO_CHECKPOINT") return `${item.summary.checkpoint_count || 0} checkpoint`;
  return item.summary.runtime_mode === "CUSTOM_BUNDLE" ? "Gói mô phỏng ZIP" : ({"hotspot-sequence": "Chạm mốc giải phẫu", sequence: "Sắp xếp quy trình", "image-region": "Chọn vùng ảnh", "audio-count": "Nghe và đếm nhịp"}[item.summary.interaction_type || ""] || "Thiết kế trực quan");
}

function Readiness({item}: {item: CatalogStation}) {
  const text = item.ready_for_exam ? "Sẵn sàng đưa vào đề" : item.issues.map(issue => issue.message_vi).join("; ") || "Chưa đủ cấu hình trạm.";
  const Icon = item.ready_for_exam ? CheckCircle2 : AlertCircle;
  return <div className={`flex min-h-5 min-w-0 items-center gap-1.5 text-[11px] leading-4 ${item.ready_for_exam ? "text-emerald-700" : "text-amber-800"}`}><Icon className="size-3.5 shrink-0" aria-hidden="true" /><p className="truncate" title={text}>{text}</p></div>;
}

function StationActions({item, busy, onView, onEdit, onAction, compact = false}: {
  item: CatalogStation; busy: string; onView: Props["onView"]; onEdit: Props["onEdit"];
  onAction: (item: CatalogStation, remove: boolean) => Promise<void>; compact?: boolean;
}) {
  const isZip = item.summary.runtime_mode === "CUSTOM_BUNDLE";
  const EditIcon = isZip ? Upload : Pencil;
  const blocked = Boolean(busy);
  return <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "justify-end" : "w-full"}`}>
    <Button variant="outline" aria-label="Xem nội dung" title="Xem nội dung" onClick={() => onView(item)} className={`${studioButtonClass} gap-1.5 text-[#0A3268] ${compact ? "w-8 px-0" : ""}`}><Eye className="size-3.5" aria-hidden="true" />{!compact && "Xem nội dung"}</Button>
    <Button variant="outline" aria-label={isZip ? "Nhập lại ZIP" : "Sửa"} title={isZip ? "Nhập lại ZIP" : "Sửa"} onClick={() => onEdit(item)} className={`${studioButtonClass} gap-1.5 ${compact ? "w-8 px-0" : ""}`}><EditIcon className="size-3.5" aria-hidden="true" />{!compact && (isZip ? "Nhập lại ZIP" : "Sửa")}</Button>
    <div className={`flex items-center gap-1 ${compact ? "" : "ml-auto"}`}>
      <Button variant="outline" disabled={blocked} aria-label={item.status === "ACTIVE" ? "Tạm dừng" : "Kích hoạt"} title={item.status === "ACTIVE" ? "Tạm dừng" : "Kích hoạt"} onClick={() => void onAction(item, false)} className={`${studioButtonClass} gap-1.5 ${compact ? "w-8 px-0" : ""}`}>
        {item.status === "ACTIVE" ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}{!compact && (item.status === "ACTIVE" ? "Tạm dừng" : "Kích hoạt")}
      </Button>
      <Button variant="ghost" disabled={blocked} aria-label={`Xóa trạm ${item.title}`} title="Xóa trạm" onClick={() => void onAction(item, true)} className="size-8 rounded-none p-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="size-3.5" aria-hidden="true" /></Button>
    </div>
  </div>;
}

export function StationManagementTable({banks, specialties, filters, onFiltersChange, onView, onEdit, onCreate, bankActions, refreshTrigger}: Props) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [cache] = useState<ThumbnailCache>(() => new Map());
  const [search, setSearch] = useState(filters.q || "");
  const [result, setResult] = useState<{key: string; data?: CatalogPage; error?: unknown} | null>(null);
  const [revision, setRevision] = useState(0); const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState<unknown>(null);
  const typedSearch = filters.q || "";
  const page = filters.page || 1;
  const requestKey = JSON.stringify({query: {q: search, page, page_size: STUDIO_PAGE_SIZE, specialty_code: filters.specialty_code, bank_id: filters.bank_id, station_type: filters.station_type, status: filters.status}, refreshTrigger, revision});
  const settled = result?.key === requestKey && search === typedSearch;
  const data = settled ? result?.data : undefined;
  const error = settled ? result?.error : undefined;
  const loading = !settled;
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typedSearch), 250);
    return () => clearTimeout(timer);
  }, [typedSearch]);
  useEffect(() => {
    if (search !== typedSearch) return;
    let live = true;
    const controller = new AbortController();
    const query = JSON.parse(requestKey).query;
    fetchStationCatalog(query, controller.signal).then(data => {
      if (!live) return;
      const lastPage = Math.max(1, Math.ceil(data.total / data.page_size));
      if (query.page > lastPage) {onFiltersChange(current => ({...current, page: lastPage})); return;}
      setResult({key: requestKey, data});
    }).catch(error => {if (live) setResult({key: requestKey, error});});
    return () => {live = false; controller.abort();};
  }, [requestKey, search, typedSearch, onFiltersChange]);
  function filter(patch: Partial<StationFilters>) {onFiltersChange(current => ({...current, ...patch, page: 1}));}
  async function action(item: CatalogStation, remove: boolean) {
    if (busy) return;
    if (remove && !(await confirm({title: "Xác nhận xóa trạm", description: `Xóa trạm “${item.title}”? Dữ liệu lịch sử vẫn được giữ.`, confirmLabel: "Xóa trạm", destructive: true}))) return;
    setBusy(`${item.station_type}:${item.station_id}`); setActionError(null);
    try {if (remove) await deleteSourceStation(item); else await setSourceStatus(item, item.status !== "ACTIVE"); setRevision(value => value + 1);}
    catch (error) {setActionError(error);} finally {setBusy("");}
  }
  const listView = filters.view === "list";
  const activeFilters = Boolean(typedSearch || filters.bank_id || filters.station_type || filters.specialty_code || filters.status);
  const actions = {busy, onView, onEdit, onAction: action};
  return <section aria-label="Danh mục trạm OSCE" className="min-w-0 space-y-4">
    {confirmationDialog}<Problem error={actionError} />
    <div className="border border-slate-200 bg-white p-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,1fr))]">
        <label className="col-span-2 min-w-0 space-y-1.5 text-xs font-medium text-slate-500 xl:col-span-1">Tìm trạm<div className="relative"><Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input aria-label="Tìm trạm" className={`${studioInputClass} pl-9`} placeholder="Tìm theo tên trạm" value={typedSearch} onChange={e => filter({q: e.target.value})} /></div></label>
        <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Chuyên ngành<select aria-label="Chuyên ngành" className={studioInputClass} value={filters.specialty_code || ""} onChange={e => filter({specialty_code: e.target.value, bank_id: ""})}><option value="">Tất cả chuyên ngành</option>{specialties.map(item => <option key={item.code} value={item.code}>{item.name} — {item.major_specialty}</option>)}</select></label>
        <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Kho trạm<select aria-label="Kho trạm" className={studioInputClass} value={filters.bank_id || ""} onChange={e => filter({bank_id: e.target.value})}><option value="">Tất cả kho</option>{banks.filter(bank => !filters.specialty_code || bank.specialty_code === filters.specialty_code).map(bank => <option key={bank._id} value={bank._id}>{bank.title}{!bank.mapped ? " (chưa gán mã)" : ""}</option>)}</select></label>
        <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Loại trạm<select aria-label="Loại trạm" className={studioInputClass} value={filters.station_type || ""} onChange={e => filter({station_type: e.target.value})}><option value="">Tất cả loại</option>{Object.entries(STATION_LABELS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
        <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Trạng thái<select aria-label="Trạng thái" className={studioInputClass} value={filters.status || ""} onChange={e => filter({status: e.target.value})}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Tạm dừng / Chưa kích hoạt</option></select></label>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-3"><span className="text-sm text-slate-600">{loading ? "Đang tải…" : `${data?.total ?? 0} trạm`}</span>{activeFilters && <Button variant="ghost" className="h-8 rounded-none px-2 text-xs text-slate-500" onClick={() => onFiltersChange(current => ({page: 1, view: current.view}))}>Xóa bộ lọc</Button>}</div>
        <div className="flex flex-wrap items-center gap-2"><CatalogViewToggle value={listView ? "list" : "grid"} onChange={view => onFiltersChange(current => ({...current, view}))} /><Button variant="outline" disabled={loading} onClick={() => {cache.clear(); setActionError(null); setRevision(value => value + 1);}} className={`${studioButtonClass} h-9 gap-1.5`}><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />Làm mới</Button>{bankActions}<Button className="h-9 gap-1.5 rounded-none bg-[#0A3268] px-3 text-xs font-semibold text-white hover:bg-blue-800" onClick={onCreate}><Plus className="size-4" aria-hidden="true" />Tạo trạm mới</Button></div>
      </div>
    </div>
    {error ? <div className="space-y-3 border border-slate-200 bg-white p-4"><Problem error={error} /><Button variant="outline" className={studioButtonClass} onClick={() => setRevision(value => value + 1)}>Thử tải lại</Button></div>
      : loading ? <p role="status" className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Đang tải kho trạm…</p>
      : !data?.items.length ? <p className="border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">{activeFilters ? "Không có trạm phù hợp bộ lọc." : "Kho chưa có trạm. Chọn Tạo trạm mới để bắt đầu."}</p>
      : listView ? <div className="overflow-x-auto border border-slate-200 bg-white"><table className="w-full min-w-[1050px] table-fixed text-sm" aria-label="Danh sách trạm"><colgroup><col className="w-[32%]" /><col className="w-[23%]" /><col className="w-[12%]" /><col className="w-[17%]" /><col className="w-[16%]" /></colgroup><thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500"><tr><th className="px-4 py-3">Trạm thi</th><th className="px-4 py-3">Chuyên ngành / Kho</th><th className="px-3 py-3">Thời lượng / Điểm</th><th className="px-3 py-3">Trạng thái</th><th className="px-4 py-3 text-right">Thao tác</th></tr></thead><tbody className="divide-y divide-slate-100">{data.items.map(item => <tr key={`${item.station_type}:${item.station_id}`} data-testid="station-card" className="hover:bg-slate-50/60"><td className="px-4 py-3"><div className="flex items-center gap-3"><StationThumbnail item={item} cache={cache} compact /><div className="min-w-0 space-y-1"><p className="text-[10px] font-medium text-[#0A3268]">{STATION_LABELS[item.station_type]}</p><h3 className="truncate text-sm font-semibold leading-5 text-slate-900" title={item.title}>{item.title}</h3><p className="truncate text-xs text-slate-500" title={stationSummary(item)}>{stationSummary(item)}</p></div></div></td><td className="px-4 py-3"><SpecialtyLabel name={item.specialty_name} code={item.specialty_code} /><p className="mt-1 truncate text-xs text-slate-500" title={item.bank_title}>{item.bank_title}</p></td><td className="px-3 py-3 text-xs tabular-nums"><p className="text-slate-700">{durationText(item.time_limit)}</p><p className="mt-1 text-slate-500">{item.max_score ?? "—"} điểm</p></td><td className="space-y-1.5 px-3 py-3"><StatusBadge item={item} /><Readiness item={item} /></td><td className="px-4 py-3"><StationActions item={item} {...actions} compact /></td></tr>)}</tbody></table></div>
      : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.items.map(item => <article key={`${item.station_type}:${item.station_id}`} data-testid="station-card" className="flex min-w-0 flex-col border border-slate-200 bg-white transition-colors hover:border-[#0A3268]/50">
        <div className="flex min-h-10 items-center px-4 pt-3 pb-2"><SpecialtyLabel name={item.specialty_name} code={item.specialty_code} /></div>
        <div className="relative mx-4"><StationThumbnail item={item} cache={cache} /><div className="absolute top-2 left-2"><StatusBadge item={item} /></div><div className="absolute right-2 bottom-2 left-2 flex justify-end"><TypeBadge item={item} /></div></div>
        <div className="flex flex-1 flex-col gap-2.5 px-4 pt-3.5 pb-3"><h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5 text-slate-900" title={item.title}>{item.title}</h3><p className="truncate text-xs text-slate-500" title={item.bank_title}>{item.bank_title}</p><div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-slate-500"><span className="inline-flex items-center gap-1.5"><Clock3 className="size-3.5 text-slate-400" aria-hidden="true" />{durationText(item.time_limit)}</span><span className="inline-flex items-center gap-1.5"><Gauge className="size-3.5 text-slate-400" aria-hidden="true" />{item.max_score ?? "—"} điểm</span></div><p className="truncate text-xs text-slate-500" title={stationSummary(item)}>{stationSummary(item)}</p><div className="mt-auto"><Readiness item={item} /></div></div>
        <div className="mt-auto flex min-h-14 items-center border-t border-slate-100 bg-slate-50/40 px-3 py-3"><StationActions item={item} {...actions} /></div>
      </article>)}</div>}
    {data && <CatalogPagination page={page} pageSize={data.page_size} total={data.total} noun="trạm" disabled={Boolean(busy)} onChange={page => onFiltersChange(current => ({...current, page}))} />}
  </section>;
}
