"use client";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { AlertCircle, Box, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Eye, FileText, Film, Gauge, LayoutGrid, List, MoreHorizontal, Pause, Pencil, Play, RefreshCw, Search, Stethoscope, Trash2, Upload } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { fetchStationCatalog, fetchMediaDetail, deleteSourceStation, setSourceStatus } from "@/features/osce-studio/services/studio.api";
import { STATION_LABELS } from "@/features/osce-studio/types/studio.types";
import type { CatalogPage, CatalogStation, SpecialtyItem, StationBankItem } from "@/features/osce-studio/types/studio.types";
import { durationText, Problem } from "@/features/osce-studio/builder/StationAuthoringFields";
export interface StationFilters {specialty_code?: string; bank_id?: string; station_type?: string; status?: string; q?: string; page?: number; view?: "grid" | "list"}
interface Props {banks: StationBankItem[]; specialties: SpecialtyItem[]; filters: StationFilters; onFiltersChange: (value: StationFilters) => void;
  onView: (item: CatalogStation) => void; onEdit: (item: CatalogStation) => void; onPreview3D: (item: CatalogStation) => void; refreshTrigger?: number}
const kindStyle = {
  THEORY: {icon: FileText, color: "text-blue-700", badge: "border-blue-100 text-blue-800"},
  PATIENT_INTERVIEW: {icon: Stethoscope, color: "text-violet-600", badge: "border-violet-100 text-violet-800"},
  VIDEO_CHECKPOINT: {icon: Film, color: "text-amber-600", badge: "border-amber-100 text-amber-800"},
  CLINICAL_3D: {icon: Box, color: "text-cyan-700", badge: "border-cyan-100 text-cyan-800"},
};
const filterClass = "h-9 w-full min-w-0 rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:text-sm";

function StationThumbnail({item, compact = false}: {item: CatalogStation; compact?: boolean}) {
  const id = item.preview_asset_id;
  const [media, setMedia] = useState<{id: string; url: string; failed?: boolean} | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    fetchMediaDetail(id).then(asset => {if (live) setMedia({id, url: asset.preview_url});}).catch(() => {});
    return () => {live = false;};
  }, [id]);
  const Icon = kindStyle[item.station_type].icon;
  const url = media?.id === id && !media?.failed ? media?.url : "";
  return <div className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-slate-50 ${compact ? "h-14 w-14 rounded-md border border-slate-100" : "h-28 w-full border-b border-slate-100 pt-6"}`} data-testid="station-thumbnail">
    {url ? <Image unoptimized fill sizes={compact ? "56px" : "(min-width: 1280px) 33vw, (min-width: 768px) 50vw, 100vw"} src={url} alt={`Minh họa ${item.title}`} className="object-contain" onError={() => setMedia(value => value ? {...value, failed: true} : value)} /> : <Icon className={`${compact ? "size-6" : "size-9"} ${kindStyle[item.station_type].color} opacity-50`} aria-hidden="true" />}
  </div>;
}

function TypeBadge({item}: {item: CatalogStation}) {
  return <span className={`inline-flex max-w-full items-center rounded-md border bg-white/95 px-2 py-1 text-[11px] font-medium leading-4 ${kindStyle[item.station_type].badge}`}>{STATION_LABELS[item.station_type]}</span>;
}

function StatusBadge({item}: {item: CatalogStation}) {
  return <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium leading-4 ${item.status === "ACTIVE" ? "border-emerald-100 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-600"}`}><span className={`size-1.5 rounded-full ${item.status === "ACTIVE" ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden="true" />{item.status === "ACTIVE" ? "Đang hoạt động" : "Tạm dừng"}</span>;
}

function stationSummary(item: CatalogStation) {
  if (item.station_type === "THEORY") return `${item.summary.question_count || 0} câu hỏi`;
  if (item.station_type === "PATIENT_INTERVIEW") return `${item.summary.patient?.name || "Thiếu bệnh nhân"} · ${item.summary.rubric_count || 0} tiêu chí`;
  if (item.station_type === "VIDEO_CHECKPOINT") return `${item.summary.checkpoint_count || 0} checkpoint`;
  return item.summary.runtime_mode === "CUSTOM_BUNDLE" ? "Gói mô phỏng ZIP" : ({"hotspot-sequence": "Chạm mốc giải phẫu", sequence: "Sắp xếp quy trình", "image-region": "Chọn vùng ảnh", "audio-count": "Nghe và đếm nhịp"}[item.summary.interaction_type || ""] || "Thiết kế trực quan");
}

function Readiness({item, compact = false}: {item: CatalogStation; compact?: boolean}) {
  const text = item.ready_for_exam ? "Sẵn sàng đưa vào đề" : item.issues.map(issue => issue.message_vi).join("; ") || "Chưa đủ cấu hình trạm.";
  const Icon = item.ready_for_exam ? CheckCircle2 : AlertCircle;
  return <div className={`flex min-w-0 items-center gap-1.5 text-[11px] leading-4 ${compact ? "" : "min-h-8 rounded-md px-2 py-1"} ${item.ready_for_exam ? `text-emerald-700 ${compact ? "" : "bg-emerald-50/70"}` : `text-amber-800 ${compact ? "" : "bg-amber-50"}`}`}><Icon className="size-3.5 shrink-0" aria-hidden="true" /><p className="truncate" title={text}>{text}</p></div>;
}

function StationActions({item, busy, onView, onEdit, onPreview3D, onAction, compact = false}: {
  item: CatalogStation; busy: string; onView: Props["onView"]; onEdit: Props["onEdit"]; onPreview3D: Props["onPreview3D"];
  onAction: (item: CatalogStation, remove: boolean) => Promise<void>; compact?: boolean;
}) {
  const isZip = item.summary.runtime_mode === "CUSTOM_BUNDLE";
  const EditIcon = isZip ? Upload : Pencil;
  return <div className={`flex items-center gap-1.5 ${compact ? "justify-end" : "w-full"}`}>
    <Button size={compact ? "icon" : "sm"} variant="outline" aria-label="Xem nội dung" title="Xem nội dung" onClick={() => onView(item)} className={`h-8 border-slate-200 text-[#0A3268] hover:bg-blue-50 ${compact ? "w-8" : "min-w-0 flex-1 gap-2 text-xs"}`}><Eye className="size-3.5" aria-hidden="true" />{!compact && "Xem nội dung"}</Button>
    <Button size="icon" variant="outline" aria-label={isZip ? "Nhập lại ZIP" : "Sửa"} title={isZip ? "Nhập lại ZIP" : "Sửa"} onClick={() => onEdit(item)} className="size-8 border-slate-200 text-slate-600"><EditIcon className="size-3.5" aria-hidden="true" /></Button>
    <DropdownMenu><DropdownMenuTrigger render={<Button size="icon" variant="ghost" disabled={Boolean(busy)} aria-label={`Thao tác trạm ${item.title}`} title="Thao tác khác" className="size-8 text-slate-500"><MoreHorizontal className="size-4" aria-hidden="true" /></Button>} />
      <DropdownMenuContent align="end" className="w-44 border border-slate-200">
        {item.station_type === "CLINICAL_3D" && <DropdownMenuItem onClick={() => onPreview3D(item)}><Play className="size-3.5" aria-hidden="true" />Xem trước</DropdownMenuItem>}
        <DropdownMenuItem disabled={Boolean(busy)} onClick={() => void onAction(item, false)}>{item.status === "ACTIVE" ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}{item.status === "ACTIVE" ? "Tạm dừng" : "Kích hoạt"}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={Boolean(busy)} variant="destructive" onClick={() => void onAction(item, true)}><Trash2 className="size-3.5" aria-hidden="true" />Xóa</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>;
}
export function StationManagementTable({banks, specialties, filters, onFiltersChange, onView, onEdit, onPreview3D, refreshTrigger}: Props) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [data, setData] = useState<CatalogPage>({items: [], total: 0, page: 1, page_size: 20});
  const [settled, setSettled] = useState(""); const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0); const [busy, setBusy] = useState("");
  const requestKey = JSON.stringify({query: {q: filters.q, page: filters.page, specialty_code: filters.specialty_code, bank_id: filters.bank_id, station_type: filters.station_type, status: filters.status}, refreshTrigger, revision});
  const loading = settled !== requestKey;
  useEffect(() => {
    let live = true;
    const query = JSON.parse(requestKey).query;
    fetchStationCatalog(query).then(result => {if (live) {setData(result); setError(null);}}).catch(error => live && setError(error)).finally(() => live && setSettled(requestKey));
    return () => { live = false; };
  }, [requestKey]);
  function filter(patch: Partial<StationFilters>) {onFiltersChange({...filters, ...patch, page: 1});}
  async function action(item: CatalogStation, remove: boolean) {
    if (busy) return;
    if (remove && !(await confirm({title: "Xác nhận xóa trạm", description: `Xóa trạm “${item.title}”? Dữ liệu lịch sử vẫn được giữ.`, confirmLabel: "Xóa trạm", destructive: true}))) return;
    setBusy(`${item.station_type}:${item.station_id}`); setError(null);
    try {if (remove) await deleteSourceStation(item); else await setSourceStatus(item, item.status !== "ACTIVE"); setRevision(value => value + 1);}
    catch (error) {setError(error);} finally {setBusy("");}
  }
  const page = filters.page || 1;
  const listView = filters.view === "list";
  const pageSize = data.page_size || 20;
  const totalPages = Math.max(1, Math.ceil(data.total / pageSize));
  const activeFilters = Boolean(filters.q || filters.bank_id || filters.station_type || filters.specialty_code || filters.status);
  const actions = {busy, onView, onEdit, onPreview3D, onAction: action};
  return <section aria-label="Danh mục trạm OSCE" className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
    {confirmationDialog}
    <div className="grid gap-3 border-b border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_repeat(4,minmax(0,1fr))]">
      <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Tìm trạm<div className="relative"><Search className="absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input className={`${filterClass} pl-9`} placeholder="Tìm theo tên trạm" value={filters.q || ""} onChange={e => filter({q: e.target.value})} /></div></label>
      <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Chuyên ngành<select className={filterClass} value={filters.specialty_code || ""} onChange={e => filter({specialty_code: e.target.value, bank_id: ""})}><option value="">Tất cả chuyên ngành</option>{specialties.map(item => <option key={item.code} value={item.code}>{item.name} — {item.major_specialty}</option>)}</select></label>
      <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Kho trạm<select className={filterClass} value={filters.bank_id || ""} onChange={e => filter({bank_id: e.target.value})}><option value="">Tất cả kho</option>{banks.filter(bank => !filters.specialty_code || bank.specialty_code === filters.specialty_code).map(bank => <option key={bank._id} value={bank._id}>{bank.title}{!bank.mapped ? " (chưa gán mã)" : ""}</option>)}</select></label>
      <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Loại trạm<select className={filterClass} value={filters.station_type || ""} onChange={e => filter({station_type: e.target.value})}><option value="">Tất cả loại</option>{Object.entries(STATION_LABELS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      <label className="min-w-0 space-y-1.5 text-xs font-medium text-slate-500">Trạng thái<select className={filterClass} value={filters.status || ""} onChange={e => filter({status: e.target.value})}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Tạm dừng / Chưa kích hoạt</option></select></label>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3"><div className="flex items-center gap-3"><span className="text-sm font-medium text-slate-700">{loading ? "Đang tải…" : `${data.total} trạm`}</span>{activeFilters && <Button size="sm" variant="ghost" className="h-7 text-xs text-slate-500" onClick={() => onFiltersChange({page: 1, view: filters.view})}>Xóa bộ lọc</Button>}</div><div className="flex items-center gap-2"><div role="group" aria-label="Kiểu hiển thị" className="flex rounded-md border border-slate-200 bg-slate-50 p-0.5"><Button size="sm" variant="ghost" aria-pressed={!listView} onClick={() => onFiltersChange({...filters, view: "grid"})} className={`h-7 gap-1.5 px-2 text-xs ${!listView ? "bg-white text-[#0A3268] shadow-xs" : "text-slate-500"}`}><LayoutGrid className="size-3.5" aria-hidden="true" />Thẻ</Button><Button size="sm" variant="ghost" aria-pressed={listView} onClick={() => onFiltersChange({...filters, view: "list"})} className={`h-7 gap-1.5 px-2 text-xs ${listView ? "bg-white text-[#0A3268] shadow-xs" : "text-slate-500"}`}><List className="size-3.5" aria-hidden="true" />Danh sách</Button></div><Button size="sm" variant="ghost" disabled={loading} onClick={() => setRevision(value => value + 1)} className="h-8 gap-1.5 text-xs text-slate-500"><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />Làm mới</Button></div></div>
    {!loading && Boolean(error) && <div className="space-y-3 p-4"><Problem error={error} /><Button variant="outline" onClick={() => setRevision(value => value + 1)}>Thử tải lại</Button></div>}
    {loading ? <p role="status" className="p-10 text-center text-sm text-slate-500">Đang tải kho trạm…</p> : !error && data.items.length === 0 ? <p className="p-10 text-center text-sm text-slate-500">{activeFilters ? "Không có trạm phù hợp bộ lọc." : "Kho chưa có trạm. Chọn Tạo trạm mới để bắt đầu."}</p> : !error && (listView ?
      <div className="overflow-x-auto"><table className="w-full min-w-[960px] table-fixed text-sm" aria-label="Danh sách trạm"><colgroup><col className="w-[34%]" /><col className="w-[23%]" /><col className="w-[12%]" /><col className="w-[16%]" /><col className="w-[15%]" /></colgroup><thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500"><tr><th className="px-4 py-3">Trạm thi</th><th className="px-4 py-3">Chuyên ngành / Kho</th><th className="px-3 py-3">Thời lượng / Điểm</th><th className="px-3 py-3">Trạng thái</th><th className="px-4 py-3 text-right">Thao tác</th></tr></thead><tbody className="divide-y divide-slate-100">{data.items.map(item => <tr key={`${item.station_type}:${item.station_id}`} data-testid="station-card" className="transition-colors hover:bg-slate-50/60"><td className="px-4 py-3"><div className="flex items-center gap-3"><StationThumbnail item={item} compact /><div className="min-w-0 space-y-1"><p className={`text-[11px] font-medium ${kindStyle[item.station_type].color}`}>{STATION_LABELS[item.station_type]}</p><h3 className="truncate text-sm font-semibold leading-5 text-slate-900" title={item.title}>{item.title}</h3><p className="truncate text-xs text-slate-500" title={stationSummary(item)}>{stationSummary(item)}</p></div></div></td><td className="px-4 py-3"><p className="truncate text-xs font-medium text-slate-700" title={item.specialty_name || "Chưa gán chuyên ngành"}>{item.specialty_name || "Chưa gán chuyên ngành"}</p><p className="mt-1 truncate text-xs text-slate-500" title={item.bank_title}>{item.bank_title}</p></td><td className="px-3 py-3 text-xs tabular-nums"><p className="text-slate-700">{durationText(item.time_limit)}</p><p className="mt-1 text-slate-500">{item.max_score ?? "—"} điểm</p></td><td className="space-y-1.5 px-3 py-3"><StatusBadge item={item} /><Readiness item={item} compact /></td><td className="px-4 py-3"><StationActions item={item} {...actions} compact /></td></tr>)}</tbody></table></div>
      : <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">{data.items.map(item => <article key={`${item.station_type}:${item.station_id}`} data-testid="station-card" className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white transition-shadow hover:shadow-sm"><div className="relative"><StationThumbnail item={item} /><div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3"><TypeBadge item={item} /><StatusBadge item={item} /></div></div><div className="flex flex-1 flex-col gap-2.5 p-4"><h3 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-900" title={item.title}>{item.title}</h3><div className="min-w-0 space-y-0.5"><p className="truncate text-xs font-medium text-slate-700">{item.specialty_name || "Chưa gán chuyên ngành"}</p><p className="truncate text-xs text-slate-500" title={item.bank_title}>{item.bank_title}</p></div><div className="flex items-center justify-between gap-3 text-xs tabular-nums text-slate-600"><span className="inline-flex items-center gap-1.5"><Clock3 className="size-3.5 text-slate-400" aria-hidden="true" />{durationText(item.time_limit)}</span><span className="inline-flex items-center gap-1.5"><Gauge className="size-3.5 text-slate-400" aria-hidden="true" />{item.max_score ?? "—"} điểm</span></div><p className="truncate text-xs text-slate-500" title={stationSummary(item)}>{stationSummary(item)}</p><Readiness item={item} /></div><div className="mt-auto border-t border-slate-100 bg-slate-50/40 px-4 py-3"><StationActions item={item} {...actions} /></div></article>)}</div>)}
    {!loading && !error && data.total > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3"><p className="text-xs text-slate-500">Hiển thị {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, data.total)} / {data.total} trạm</p>{totalPages > 1 && <nav aria-label="Phân trang kho trạm" className="flex items-center gap-3"><span className="text-xs text-slate-500">Trang {page} / {totalPages}</span><Button size="sm" variant="outline" disabled={page === 1} onClick={() => onFiltersChange({...filters, page: page - 1})} className="h-8 text-xs"><ChevronLeft className="size-3.5" aria-hidden="true" />Trang trước</Button><Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => onFiltersChange({...filters, page: page + 1})} className="h-8 text-xs">Trang sau<ChevronRight className="size-3.5" aria-hidden="true" /></Button></nav>}</div>}
  </section>;
}
