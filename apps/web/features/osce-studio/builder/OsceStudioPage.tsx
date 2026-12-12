"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { Box, ClipboardList, Images } from "lucide-react";
import { StationManagementTable } from "@/features/admin/components/StationManagementTable";
import type { StationFilters } from "@/features/admin/components/StationManagementTable";
import { StationPackageUploader } from "@/features/admin/components/StationPackageUploader";
import { StationPreviewModal } from "@/features/admin/components/StationPreviewModal";
import { fetchStationPreviewUrl } from "@/features/admin/services/osce-station-admin.api";
import type { StationPreviewResponse } from "@/features/admin/services/osce-station-admin.api";
import { fetchSpecialties } from "../services/studio.api";
import { STATION_LABELS } from "../types/studio.types";
import type { CatalogStation, SpecialtyItem, StationKind } from "../types/studio.types";
import { AssetLibraryTab } from "./AssetLibraryTab";
import { StationEditor } from "./StationEditor";
import { TemplatePreviewModal } from "./TemplatePreviewModal";
import { TheoryStationEditor } from "./TheoryStationEditor";
import { InterviewStationEditor } from "./InterviewStationEditor";
import { VideoStationEditor } from "./VideoStationEditor";
import { authoringFieldClass as fieldClass, Field, Problem, SpecialtySelect } from "./StationAuthoringFields";
import { ExamManagementTable, type ExamFilters } from "./ExamManagementTable";

export function OsceStudioPage() {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [tab, setTab] = useState<"list" | "create" | "library" | "exams">("exams");
  const [kind, setKind] = useState<StationKind>("THEORY"); const [zip, setZip] = useState(false);
  const [specialties, setSpecialties] = useState<SpecialtyItem[]>([]);
  const [filters, setFilters] = useState<StationFilters>({page: 1, view: "grid"});
  const [examFilters, setExamFilters] = useState<ExamFilters>({specialty_code: "", status: "", q: "", page: 1, view: "grid"});
  const [editing, setEditing] = useState<CatalogStation | null>(null); const [readOnly, setReadOnly] = useState(false);
  const [dirty, setDirty] = useState(false); const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState<unknown>(null); const [loading, setLoading] = useState(true);
  const [zipSpecialty, setZipSpecialty] = useState(""); const [templatePreview, setTemplatePreview] = useState<string | null>(null);
  const [preview, setPreview] = useState<{url: string; title: string; code?: string; id?: string; data?: StationPreviewResponse}>();
  const load = useCallback(() => fetchSpecialties().then(setSpecialties)
    .catch(setError).finally(() => setLoading(false)), []);
  useEffect(() => {void load();}, [load]);
  async function leave() {return !dirty || (await confirm({"title": "Rời màn hình chưa lưu", "description": "Có thay đổi chưa lưu. Bạn có muốn rời màn hình này?", "confirmLabel": "Bỏ thay đổi", "destructive": true}));}
  async function navigate(next: "list" | "create" | "library" | "exams") {
    if (next === tab) return;
    if (!(await leave())) return; setDirty(false); setEditing(null); setReadOnly(false); setTab(next); setZip(false);
    if (next === "create") setZipSpecialty(filters.specialty_code || "");
  }
  async function preview3D(item: CatalogStation) {
    if (item.summary.runtime_mode === "DECLARATIVE_TEMPLATE") {setTemplatePreview(item.station_id); return;}
    try {const data = await fetchStationPreviewUrl(item.station_id); setPreview({url: data.preview_url, title: item.title, id: item.station_id, data});}
    catch (error) {setError(error);}
  }
  async function open(item: CatalogStation, view: boolean) {
    if (!(await leave())) return;
    if (item.station_type === "CLINICAL_3D" && view) {void preview3D(item); return;}
    setEditing(item); setKind(item.station_type); setReadOnly(view); setTab("create"); setDirty(false);
    setZip(item.summary.runtime_mode === "CUSTOM_BUNDLE"); setZipSpecialty(item.specialty_code || "");
  }
  const editorProps = {specialties, specialtyCode: filters.specialty_code, stationId: editing?.station_id, readOnly, onSaved: () => setRefresh(value => value + 1), onCancel: () => navigate("list"), onDirtyChange: setDirty};
  return <div className="space-y-5 pb-12">{confirmationDialog}
    <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center"><div><h1 className="text-2xl font-bold tracking-tight text-slate-900">OSCE Studio</h1><p className="mt-1 text-sm text-slate-500">Quản lý đề thi và các trạm.</p></div>
      <nav aria-label="Các khu vực OSCE Studio" className="inline-flex max-w-full self-start overflow-x-auto border border-slate-200 bg-white p-1 lg:self-auto">
        {([{value: "exams", label: "Đề OSCE", icon: ClipboardList}, {value: "list", label: "Danh sách trạm", icon: Box}, {value: "library", label: "Kho tài nguyên", icon: Images}] as const).map(({value, label, icon: Icon}) => {
          const active = tab === value || (value === "list" && tab === "create");
          return <Button key={value} variant="ghost" aria-pressed={active} onClick={() => navigate(value)} className={`h-9 shrink-0 gap-1.5 rounded-none px-2.5 text-xs font-semibold sm:h-10 sm:gap-2 sm:px-4 sm:text-sm ${active ? "bg-[#0A3268] text-white hover:bg-[#0A3268] hover:text-white" : "text-slate-600 hover:bg-slate-50"}`}><Icon className="size-4" aria-hidden="true" />{label}</Button>;
        })}
      </nav>
    </header>
    <Problem error={error} />{Boolean(error) && <Button variant="outline" onClick={() => {setLoading(true); setError(null); void load();}}>Tải lại danh mục</Button>}
    {loading ? <p role="status">Đang tải danh mục chuyên ngành…</p> : <>
      {tab === "list" && <StationManagementTable specialties={specialties} filters={filters} onFiltersChange={setFilters} onView={item => open(item, true)} onEdit={item => open(item, false)} onCreate={() => navigate("create")} refreshTrigger={refresh} />}
      {tab === "create" && <div className="space-y-4 [&_button]:rounded-none [&_input]:rounded-none [&_select]:rounded-none [&_textarea]:rounded-none">
        <div className="flex items-center justify-between gap-3"><Button variant="outline" className="rounded-none" onClick={() => navigate("list")}>Quay lại danh sách trạm</Button></div>
        {!editing && <label className="block max-w-md text-sm font-medium">Loại trạm<select aria-label="Loại trạm" className={fieldClass} value={kind} onChange={async event => {const nextKind = event.target.value as StationKind; if (!(await leave())) return; setDirty(false); setKind(nextKind); setZip(false);}}>{Object.entries(STATION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
        {editing && <p className="text-sm font-medium">{readOnly ? "Xem nội dung" : "Chỉnh sửa"}: {editing.title} · {STATION_LABELS[editing.station_type]}</p>}
        {kind === "THEORY" && <TheoryStationEditor key={editing?.station_id || "new-theory"} {...editorProps} />}
        {kind === "PATIENT_INTERVIEW" && <InterviewStationEditor key={editing?.station_id || "new-interview"} {...editorProps} />}
        {kind === "VIDEO_CHECKPOINT" && <VideoStationEditor key={editing?.station_id || "new-video"} {...editorProps} />}
        {kind === "CLINICAL_3D" && <>
          {!editing && <div className="flex gap-2"><Button variant={!zip ? "default" : "outline"} onClick={async () => {if (await leave()) {setZip(false); setDirty(false);}}}>Thiết kế trực quan</Button><Button variant={zip ? "default" : "outline"} onClick={async () => {if (await leave()) {setZip(true); setDirty(false);}}}>Nhập gói ZIP</Button></div>}
          {zip ? <div className="space-y-4 rounded-none border border-slate-200 bg-white p-4 sm:p-6 [&_*]:rounded-none"><div className="max-w-xl"><Field label="Chuyên ngành"><SpecialtySelect specialties={specialties} value={zipSpecialty} onChange={setZipSpecialty} /></Field></div>
            {editing && <p className="text-sm text-amber-800">Nhập gói có cùng mã trạm trong manifest để cập nhật. Các tệp đã nhập trước được giữ theo revision.</p>}
            {specialties.some(item => item.code === zipSpecialty) ? <StationPackageUploader specialtyCode={zipSpecialty} onUploadSuccess={() => {setRefresh(value => value + 1); setDirty(false);}} onOpenPreview={(url, title, code, data, id) => setPreview({url, title, code, data, id})} /> : <p className="text-sm text-amber-800">Chọn chuyên ngành trước khi tải gói.</p>}
          </div> : <StationEditor key={editing?.station_id || "new-visual"} specialties={specialties} initialSpecialtyCode={filters.specialty_code} editingStationId={editing?.station_id} onDirtyChange={setDirty} onSaved={() => {setRefresh(value => value + 1); setEditing(null); setTab("list"); setDirty(false);}} onCancelEdit={() => navigate("list")} />}
        </>}
      </div>}
      {tab === "library" && <AssetLibraryTab />}
      {tab === "exams" && <ExamManagementTable specialties={specialties} filters={examFilters} onFiltersChange={setExamFilters} onDirtyChange={setDirty} onPreview3D={preview3D} />}
    </>}
    <TemplatePreviewModal open={Boolean(templatePreview)} onClose={() => setTemplatePreview(null)} stationId={templatePreview} />
    <StationPreviewModal isOpen={Boolean(preview)} onClose={() => setPreview(undefined)} previewUrl={preview?.url || ""} stationTitle={preview?.title || ""} stationCode={preview?.code} stationId={preview?.id} previewData={preview?.data} />
  </div>;
}
