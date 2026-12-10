"use client";
import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { Box, ChevronDown, ClipboardList, FolderPlus, Folders, Images, Pencil } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { StationManagementTable } from "@/features/admin/components/StationManagementTable";
import type { StationFilters } from "@/features/admin/components/StationManagementTable";
import { StationPackageUploader } from "@/features/admin/components/StationPackageUploader";
import { StationPreviewModal } from "@/features/admin/components/StationPreviewModal";
import { fetchStationPreviewUrl } from "@/features/admin/services/osce-station-admin.api";
import type { StationPreviewResponse } from "@/features/admin/services/osce-station-admin.api";
import { fetchSpecialties, fetchStationBanks } from "../services/studio.api";
import { STATION_LABELS } from "../types/studio.types";
import type { CatalogStation, SpecialtyItem, StationBankItem, StationKind } from "../types/studio.types";
import { AssetLibraryTab } from "./AssetLibraryTab";
import { CreateStationBankModal } from "./CreateStationBankModal";
import { StationEditor } from "./StationEditor";
import { TemplatePreviewModal } from "./TemplatePreviewModal";
import { TheoryStationEditor } from "./TheoryStationEditor";
import { InterviewStationEditor } from "./InterviewStationEditor";
import { VideoStationEditor } from "./VideoStationEditor";
import { authoringFieldClass as fieldClass, Field, Problem, StationBankSelect } from "./StationAuthoringFields";
import { ExamManagementTable, type ExamFilters } from "./ExamManagementTable";

export function OsceStudioPage() {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [tab, setTab] = useState<"list" | "create" | "library" | "exams">("exams");
  const [kind, setKind] = useState<StationKind>("THEORY"); const [zip, setZip] = useState(false);
  const [banks, setBanks] = useState<StationBankItem[]>([]); const [specialties, setSpecialties] = useState<SpecialtyItem[]>([]);
  const [filters, setFilters] = useState<StationFilters>({page: 1, view: "grid"});
  const [examFilters, setExamFilters] = useState<ExamFilters>({specialty_code: "", status: "", q: "", page: 1, view: "grid"});
  const [editing, setEditing] = useState<CatalogStation | null>(null); const [readOnly, setReadOnly] = useState(false);
  const [dirty, setDirty] = useState(false); const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState<unknown>(null); const [loading, setLoading] = useState(true);
  const [bankModal, setBankModal] = useState(false); const [editBank, setEditBank] = useState<StationBankItem | null>(null);
  const [zipBank, setZipBank] = useState(""); const [templatePreview, setTemplatePreview] = useState<string | null>(null);
  const [preview, setPreview] = useState<{url: string; title: string; code?: string; id?: string; data?: StationPreviewResponse}>();
  const load = useCallback(() => Promise.all([fetchStationBanks(), fetchSpecialties()])
    .then(([loadedBanks, catalog]) => {setBanks(loadedBanks); setSpecialties(catalog);})
    .catch(setError).finally(() => setLoading(false)), []);
  useEffect(() => {void load();}, [load]);
  async function leave() {return !dirty || (await confirm({"title": "Rời màn hình chưa lưu", "description": "Có thay đổi chưa lưu. Bạn có muốn rời màn hình này?", "confirmLabel": "Bỏ thay đổi", "destructive": true}));}
  async function navigate(next: "list" | "create" | "library" | "exams") {
    if (next === tab) return;
    if (!(await leave())) return; setDirty(false); setEditing(null); setReadOnly(false); setTab(next); setZip(false);
    if (next === "create") setZipBank(filters.bank_id || "");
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
    setZip(item.summary.runtime_mode === "CUSTOM_BUNDLE"); setZipBank(item.station_bank_id);
  }
  function bankSaved(bank: StationBankItem) {
    setBanks(rows => [...rows.filter(row => row._id !== bank._id), bank]);
    setFilters(value => ({...value, bank_id: bank._id, specialty_code: bank.specialty_code || "", page: 1}));
    setZipBank(bank._id); setRefresh(value => value + 1);
  }
  const selectedBank = banks.find(bank => bank._id === filters.bank_id);
  const bankActions = <DropdownMenu><DropdownMenuTrigger render={<Button variant="outline" aria-label="Quản lý kho" title="Quản lý kho" className="h-9 gap-1.5 rounded-none border-slate-200 text-xs text-slate-600"><Folders className="size-4" aria-hidden="true" /><span className="hidden sm:inline">Quản lý kho</span><ChevronDown className="size-3.5" aria-hidden="true" /></Button>} />
    <DropdownMenuContent align="end" className="w-52 rounded-none border border-slate-200"><DropdownMenuItem onClick={() => {setEditBank(null); setBankModal(true);}}><FolderPlus className="size-4" aria-hidden="true" />Tạo kho</DropdownMenuItem><DropdownMenuItem disabled={!selectedBank} onClick={() => {setEditBank(selectedBank || null); setBankModal(true);}}><Pencil className="size-4" aria-hidden="true" />Sửa kho đang chọn</DropdownMenuItem></DropdownMenuContent>
  </DropdownMenu>;
  const editorProps = {banks, bankId: filters.bank_id, stationId: editing?.station_id, readOnly, onSaved: () => setRefresh(value => value + 1), onCancel: () => navigate("list"), onDirtyChange: setDirty};
  return <div className="space-y-5 pb-12">{confirmationDialog}
    <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center"><div><h1 className="text-2xl font-bold tracking-tight text-slate-900">OSCE Studio</h1><p className="mt-1 text-sm text-slate-500">Quản lý đề thi và các trạm.</p></div>
      <nav aria-label="Các khu vực OSCE Studio" className="inline-flex max-w-full self-start overflow-x-auto border border-slate-200 bg-white p-1 lg:self-auto">
        {([{value: "exams", label: "Đề OSCE", icon: ClipboardList}, {value: "list", label: "Kho trạm", icon: Box}, {value: "library", label: "Kho tài nguyên", icon: Images}] as const).map(({value, label, icon: Icon}) => {
          const active = tab === value || (value === "list" && tab === "create");
          return <Button key={value} variant="ghost" aria-pressed={active} onClick={() => navigate(value)} className={`h-9 shrink-0 gap-1.5 rounded-none px-2.5 text-xs font-semibold sm:h-10 sm:gap-2 sm:px-4 sm:text-sm ${active ? "bg-[#0A3268] text-white hover:bg-[#0A3268] hover:text-white" : "text-slate-600 hover:bg-slate-50"}`}><Icon className="size-4" aria-hidden="true" />{label}</Button>;
        })}
      </nav>
    </header>
    <Problem error={error} />{Boolean(error) && <Button variant="outline" onClick={() => {setLoading(true); setError(null); void load();}}>Tải lại danh mục</Button>}
    {loading ? <p role="status">Đang tải danh mục chuyên ngành và kho…</p> : <>
      {tab === "list" && <StationManagementTable banks={banks} specialties={specialties} filters={filters} onFiltersChange={setFilters} onView={item => open(item, true)} onEdit={item => open(item, false)} onCreate={() => navigate("create")} bankActions={bankActions} refreshTrigger={refresh} />}
      {tab === "create" && <div className="space-y-4">
        <div className="flex items-center justify-between gap-3"><Button variant="outline" className="rounded-none" onClick={() => navigate("list")}>Quay lại kho trạm</Button>{bankActions}</div>
        {!editing && <label className="block max-w-md text-sm font-medium">Loại trạm<select className={fieldClass} value={kind} onChange={async event => {const nextKind = event.target.value as StationKind; if (!(await leave())) return; setDirty(false); setKind(nextKind); setZip(false);}}>{Object.entries(STATION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
        {editing && <p className="text-sm font-medium">{readOnly ? "Xem nội dung" : "Chỉnh sửa"}: {editing.title} · {STATION_LABELS[editing.station_type]}</p>}
        {kind === "THEORY" && <TheoryStationEditor key={editing?.station_id || "new-theory"} {...editorProps} />}
        {kind === "PATIENT_INTERVIEW" && <InterviewStationEditor key={editing?.station_id || "new-interview"} {...editorProps} />}
        {kind === "VIDEO_CHECKPOINT" && <VideoStationEditor key={editing?.station_id || "new-video"} {...editorProps} />}
        {kind === "CLINICAL_3D" && <>
          {!editing && <div className="flex gap-2"><Button variant={!zip ? "default" : "outline"} onClick={async () => {if (await leave()) {setZip(false); setDirty(false);}}}>Thiết kế trực quan</Button><Button variant={zip ? "default" : "outline"} onClick={async () => {if (await leave()) {setZip(true); setDirty(false);}}}>Nhập gói ZIP</Button></div>}
          {zip ? <div className="space-y-4 rounded-[3px] border border-slate-200 bg-white p-4 sm:p-6"><div className="max-w-xl"><Field label="Kho trạm"><StationBankSelect banks={banks} value={zipBank} onChange={setZipBank} /></Field></div>
            {editing && <p className="text-sm text-amber-800">Nhập gói có cùng mã trạm trong manifest để cập nhật. Các tệp đã nhập trước được giữ theo revision.</p>}
            {banks.find(bank => bank._id === zipBank)?.mapped ? <StationPackageUploader stationBankId={zipBank} onUploadSuccess={() => {setRefresh(value => value + 1); setDirty(false);}} onOpenPreview={(url, title, code, data, id) => setPreview({url, title, code, data, id})} /> : <p className="text-sm text-amber-800">Chọn hoặc cập nhật chuyên ngành cho kho trước khi tải gói.</p>}
          </div> : <StationEditor key={editing?.station_id || "new-visual"} banks={banks} initialBankId={filters.bank_id} editingStationId={editing?.station_id} onDirtyChange={setDirty} onSaved={() => {setRefresh(value => value + 1); setEditing(null); setTab("list"); setDirty(false);}} onCancelEdit={() => navigate("list")} />}
        </>}
      </div>}
      {tab === "library" && <AssetLibraryTab />}
      {tab === "exams" && <ExamManagementTable banks={banks} specialties={specialties} filters={examFilters} onFiltersChange={setExamFilters} onDirtyChange={setDirty} onPreview3D={preview3D} />}
    </>}
    <CreateStationBankModal open={bankModal} bank={editBank} defaultSpecialty={filters.specialty_code} onClose={() => setBankModal(false)} onCreated={bankSaved} />
    <TemplatePreviewModal open={Boolean(templatePreview)} onClose={() => setTemplatePreview(null)} stationId={templatePreview} />
    <StationPreviewModal isOpen={Boolean(preview)} onClose={() => setPreview(undefined)} previewUrl={preview?.url || ""} stationTitle={preview?.title || ""} stationCode={preview?.code} stationId={preview?.id} previewData={preview?.data} />
  </div>;
}
