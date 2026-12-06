"use client";
import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { fetchStationCatalog, fetchMediaDetail, deleteSourceStation, setSourceStatus } from "@/features/osce-studio/services/studio.api";
import { STATION_LABELS } from "@/features/osce-studio/types/studio.types";
import type { CatalogPage, CatalogStation, SpecialtyItem, StationBankItem } from "@/features/osce-studio/types/studio.types";
import { durationText, fieldClass, Problem } from "@/features/osce-studio/builder/StationAuthoringFields";
export interface StationFilters {specialty_code?: string; bank_id?: string; station_type?: string; status?: string; q?: string; page?: number; view?: "grid" | "list"}
interface Props {banks: StationBankItem[]; specialties: SpecialtyItem[]; filters: StationFilters; onFiltersChange: (value: StationFilters) => void;
  onView: (item: CatalogStation) => void; onEdit: (item: CatalogStation) => void; onPreview3D: (item: CatalogStation) => void; refreshTrigger?: number}
function StationThumbnail({id, title}: {id: string; title: string}) {
  const [url, setUrl] = useState("");
  useEffect(() => {let live = true; fetchMediaDetail(id).then(asset => live && setUrl(asset.preview_url)).catch(() => {}); return () => {live = false;};}, [id]);
  return url ? <Image unoptimized src={url} width={320} height={160} alt={title} className="h-36 w-full bg-slate-50 object-contain" /> : null;
}
export function StationManagementTable({banks, specialties, filters, onFiltersChange, onView, onEdit, onPreview3D, refreshTrigger}: Props) {
  const [data, setData] = useState<CatalogPage>({items: [], total: 0, page: 1, page_size: 20});
  const [settled, setSettled] = useState(""); const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0); const [busy, setBusy] = useState("");
  const requestKey = JSON.stringify([filters, refreshTrigger, revision]);
  const loading = settled !== requestKey;
  useEffect(() => {
    let live = true;
    const query = {q: filters.q, page: filters.page, specialty_code: filters.specialty_code, bank_id: filters.bank_id, station_type: filters.station_type, status: filters.status};
    fetchStationCatalog(query).then(result => {if (live) {setData(result); setError(null);}}).catch(error => live && setError(error)).finally(() => live && setSettled(requestKey));
    return () => { live = false; };
  }, [filters, refreshTrigger, revision, requestKey]);
  function filter(patch: Partial<StationFilters>) {onFiltersChange({...filters, ...patch, page: 1});}
  async function action(item: CatalogStation, remove: boolean) {
    if (busy) return;
    if (remove && !window.confirm(`Xóa trạm “${item.title}”? Dữ liệu lịch sử được giữ theo quy tắc của loại trạm.`)) return;
    setBusy(`${item.station_type}:${item.station_id}`); setError(null);
    try {if (remove) await deleteSourceStation(item); else await setSourceStatus(item, item.status !== "ACTIVE"); setRevision(value => value + 1);}
    catch (error) {setError(error);} finally {setBusy("");}
  }
  const page = filters.page || 1;
  return <div className="space-y-4">
    <div className="grid gap-3 border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-sm">Tìm trạm<input className={fieldClass} placeholder="Tìm theo tên trạm" value={filters.q || ""} onChange={e => filter({q: e.target.value})} /></label>
      <label className="text-sm">Chuyên ngành<select className={fieldClass} value={filters.specialty_code || ""} onChange={e => filter({specialty_code: e.target.value, bank_id: ""})}><option value="">Tất cả chuyên ngành</option>{specialties.map(item => <option key={item.code} value={item.code}>{item.name} — {item.major_specialty}</option>)}</select></label>
      <label className="text-sm">Kho trạm<select className={fieldClass} value={filters.bank_id || ""} onChange={e => filter({bank_id: e.target.value})}><option value="">Tất cả kho</option>{banks.filter(bank => !filters.specialty_code || bank.specialty_code === filters.specialty_code).map(bank => <option key={bank._id} value={bank._id}>{bank.title}{!bank.mapped ? " (chưa gán mã)" : ""}</option>)}</select></label>
      <label className="text-sm">Loại trạm<select className={fieldClass} value={filters.station_type || ""} onChange={e => filter({station_type: e.target.value})}><option value="">Tất cả loại</option>{Object.entries(STATION_LABELS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      <label className="text-sm">Trạng thái<select className={fieldClass} value={filters.status || ""} onChange={e => filter({status: e.target.value})}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Tạm dừng / Chưa kích hoạt</option></select></label>
    </div>
    <div className="flex flex-wrap gap-2 items-center"><Button variant="outline" onClick={() => onFiltersChange({...filters, view: "grid"})}>Thẻ</Button><Button variant="outline" onClick={() => onFiltersChange({...filters, view: "list"})}>Danh sách</Button><Button variant="outline" onClick={() => setRevision(value => value + 1)}>Làm mới</Button><span className="ml-auto text-sm">{data.total} trạm</span></div>
    <Problem error={error} />
    {Boolean(error) && <Button variant="outline" onClick={() => setRevision(value => value + 1)}>Thử tải lại</Button>}
    {loading ? <p role="status" className="border bg-white p-8 text-center">Đang tải kho trạm…</p> : !error && data.items.length === 0 ? <p className="border bg-white p-8 text-center">{filters.q || filters.bank_id || filters.station_type || filters.specialty_code || filters.status ? "Không có trạm phù hợp bộ lọc." : "Kho chưa có trạm. Chọn Tạo trạm mới để bắt đầu."}</p> : !error && <div className={filters.view === "list" ? "space-y-3" : "grid gap-4 md:grid-cols-2 xl:grid-cols-3"}>
      {data.items.map(item => <article key={`${item.station_type}:${item.station_id}`} data-testid="station-card" className="flex flex-col gap-3 border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap justify-between gap-2 text-xs"><span className="border px-2 py-1 text-[#0A3268]">{STATION_LABELS[item.station_type]}</span><span className={item.status === "ACTIVE" ? "text-emerald-700" : "text-slate-500"}>{item.status === "ACTIVE" ? "Đang hoạt động" : "Tạm dừng / Chưa kích hoạt"}</span></div>
        <h3 className="font-semibold text-slate-900">{item.title}</h3><p className="text-sm text-slate-600">{item.specialty_name || "Chưa gán chuyên ngành"} · {item.bank_title}</p>
        {item.preview_asset_id && <StationThumbnail key={item.preview_asset_id} id={item.preview_asset_id} title={item.title} />}
        <p className="text-sm">{durationText(item.time_limit)} · {item.max_score ?? "—"} điểm</p>
        <p className="text-sm text-slate-600">{item.station_type === "THEORY" ? `${item.summary.question_count || 0} câu hỏi` : item.station_type === "PATIENT_INTERVIEW" ? `${item.summary.patient?.name || "Thiếu bệnh nhân"} · ${item.summary.rubric_count || 0} tiêu chí` : item.station_type === "VIDEO_CHECKPOINT" ? `${item.summary.checkpoint_count || 0} checkpoint` : item.summary.runtime_mode === "CUSTOM_BUNDLE" ? "Gói mô phỏng ZIP" : ({"hotspot-sequence": "Chạm mốc giải phẫu", sequence: "Sắp xếp quy trình", "image-region": "Chọn vùng ảnh", "audio-count": "Nghe và đếm nhịp"}[item.summary.interaction_type || ""] || "Thiết kế trực quan")}</p>
        {item.ready_for_exam ? <p className="text-xs text-emerald-700">Sẵn sàng đưa vào đề</p> : <ul className="text-xs text-amber-800">{item.issues.map((issue, i) => <li key={i}>{issue.message_vi}</li>)}</ul>}
        <div className="mt-auto flex flex-wrap gap-2 border-t pt-3">
          <Button size="sm" variant="outline" onClick={() => onView(item)}>Xem nội dung</Button>
          <Button size="sm" variant="outline" onClick={() => onEdit(item)}>{item.summary.runtime_mode === "CUSTOM_BUNDLE" ? "Nhập lại ZIP" : "Sửa"}</Button>
          {item.station_type === "CLINICAL_3D" && <Button size="sm" variant="outline" onClick={() => onPreview3D(item)}>Xem trước</Button>}
          <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void action(item, false)}>{item.status === "ACTIVE" ? "Tạm dừng" : "Kích hoạt"}</Button>
          <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void action(item, true)}>Xóa</Button>
        </div>
      </article>)}
    </div>}
    <div className="flex justify-center items-center gap-4 text-sm"><Button variant="outline" disabled={page === 1 || loading} onClick={() => onFiltersChange({...filters, page: page - 1})}>Trang trước</Button><span>Trang {page} / {Math.max(1, Math.ceil(data.total / 20))}</span><Button variant="outline" disabled={page * 20 >= data.total || loading} onClick={() => onFiltersChange({...filters, page: page + 1})}>Trang sau</Button></div>
  </div>;
}
