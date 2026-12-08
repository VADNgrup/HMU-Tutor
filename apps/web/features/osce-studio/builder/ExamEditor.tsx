"use client";
import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowLeft, MoreHorizontal, Play, Save, Send } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchExam, fetchSourceStation, fetchStationCatalog, newObjectId, previewExam, publishExam, saveExam, StudioError, validateExam } from "../services/studio.api";
import { STATION_LABELS } from "../types/studio.types";
import type { CatalogPage, CatalogStation, ExamDefinition, ExamPosition, ExamValidation, OsceExam, SpecialtyItem, StationBankItem, StationKind } from "../types/studio.types";
import { Field, fieldClass, Problem } from "./StationAuthoringFields";
import { TheoryStationEditor } from "./TheoryStationEditor";
import { InterviewStationEditor } from "./InterviewStationEditor";
import { VideoStationEditor } from "./VideoStationEditor";

interface Props {
  initial: OsceExam | null; banks: StationBankItem[]; specialties: SpecialtyItem[];
  onSaved: () => void; onCancel: () => void; onDirtyChange: (dirty: boolean) => void;
  onPreview3D: (item: CatalogStation) => void;
}
const emptyDraft = (): ExamDefinition => ({title: "", specialty_code: null, instruction: "", positions: []});

export function ExamEditor({initial, banks, specialties, onSaved, onCancel, onDirtyChange, onPreview3D}: Props) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const [exam, setExam] = useState(initial);
  const [draft, setDraft] = useState<ExamDefinition>(() => initial?.draft || emptyDraft());
  const [code] = useState(() => initial?.code || `OSCE-${newObjectId().slice(0, 12).toUpperCase()}`);
  const [dirty, setDirty] = useState(false); const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null); const [notice, setNotice] = useState("");
  const [validation, setValidation] = useState<ExamValidation | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [previewLink, setPreviewLink] = useState("");
  const [pickerId, setPickerId] = useState<string | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const fixedKey = JSON.stringify([...draft.positions, ...(exam?.published?.positions || [])].filter(p => p.selection_mode === "FIXED" && p.station_id && p.station_type).map(p => [p.station_type, p.station_id]));
  useEffect(() => {
    let live = true;
    const refs: [StationKind, string][] = Array.from(new Map<string, [StationKind, string]>(JSON.parse(fixedKey).map(([kind, id]: [StationKind, string]) => [`${kind}:${id}`, [kind, id]])).values());
    Promise.all(refs.map(async ([kind, id]) => {
      try {return [`${kind}:${id}`, (await fetchSourceStation(kind, id)).title] as const;}
      catch {return [`${kind}:${id}`, "Không tải được tên trạm"] as const;}
    }))
      .then(rows => {if (live) setTitles(Object.fromEntries(rows));}).catch(() => { /* Metadata only; validation reports missing sources. */ });
    return () => {live = false;};
  }, [fixedKey]);
  useEffect(() => {onDirtyChange(dirty);}, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {event.preventDefault(); event.returnValue = "";};
    window.addEventListener("beforeunload", guard); return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  function change(next: ExamDefinition) {setDraft(next); setDirty(true); setValidation(null); setNotice("");}
  function positionChange(id: string, patch: Partial<ExamPosition>) {
    change({...draft, positions: draft.positions.map(p => p.id === id ? {...p, ...patch} : p)});
  }
  async function changeSelector(position: ExamPosition, patch: Partial<ExamPosition>) {
    if ((position.station_id || position.bank_ids.length) && !(await confirm({"title": "Đổi nguồn của vị trí", "description": "Đổi loại hoặc cách chọn sẽ bỏ nguồn ở vị trí này. Tiếp tục?", "confirmLabel": "Đổi nguồn", "destructive": false}))) return;
    positionChange(position.id, {...patch, station_id: null, bank_ids: []}); setPickerId(null);
  }
  function move(index: number, step: number) {
    const positions = [...draft.positions]; [positions[index], positions[index + step]] = [positions[index + step], positions[index]];
    change({...draft, positions});
  }
  async function action(mode: "save" | "validate" | "publish") {
    setBusy(true); setError(null); setNotice("");
    try {
      let current = exam;
      if (!current || dirty) {
        current = await saveExam(draft, current, code);
        setExam(current); setDirty(false); onSaved();
      }
      if (mode === "validate") {
        const result = await validateExam(current); setValidation(result);
        setNotice(result.valid ? "Đề đủ nguồn để phân không lặp trạm tại thời điểm kiểm tra." : "Đề chưa đủ điều kiện. Kiểm tra các lỗi được đánh dấu.");
      } else if (mode === "publish") {
        const published = await publishExam(current); setExam(published); setValidation(null); onSaved();
        setNotice("Đã phát hành đề.");
      } else setNotice("Đã lưu nháp. Bản phát hành được giữ riêng.");
    } catch (error) {
      setError(error);
      if (error instanceof StudioError && error.uncertain) setUncertain(true);
    } finally {setBusy(false);}
  }
  async function reload() {
    if (!exam || !(await confirm({"title": "Tải lại bản máy chủ", "description": "Tải bản máy chủ sẽ thay phần đang nhập. Tiếp tục?", "confirmLabel": "Tải lại", "destructive": true}))) return;
    setBusy(true); setError(null);
    try {const latest = await fetchExam(exam.id); setExam(latest); setDraft(latest.draft); setDirty(false); setUncertain(false); setValidation(null); setNotice("Đã tải bản máy chủ.");}
    catch (error) {setError(error);} finally {setBusy(false);}
  }
  async function preview(source: "DRAFT" | "PUBLISHED") {
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    setBusy(true); setError(null); setPreviewLink("");
    try {
      let current = exam;
      if (source === "DRAFT" && (!current || dirty)) {
        current = await saveExam(draft, current, code); setExam(current); setDirty(false); onSaved();
      }
      if (!current) throw new Error("Lưu nháp trước khi chạy thử.");
      const session = await previewExam(current, source);
      const url = `/chay-tram/${session.session_id}`;
      setPreviewLink(url);
      if (tab) tab.location.href = url;
      setNotice("Đã chuẩn bị lượt chạy thử riêng. Nội dung hiện tại của đề không bị thay đổi bởi thao tác thi.");
    } catch (error) {
      tab?.close(); setError(error);
      if (error instanceof StudioError && error.uncertain && !exam) setUncertain(true);
    } finally {setBusy(false);}
  }
  const picker = draft.positions.find(p => p.id === pickerId);
  const compatibleBanks = banks.filter(bank => bank.specialty_code === draft.specialty_code);
  const issues = validation?.issues || [];
  return <section className="space-y-4">{confirmationDialog}
    <header className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 xl:flex-row xl:items-center">
      <div className="flex min-w-0 items-start gap-2">
        <Button variant="ghost" size="icon" className="shrink-0 text-slate-500" aria-label="Quay lại danh sách đề" title="Quay lại danh sách đề" disabled={busy} onClick={async () => {if (!dirty || (await confirm({title: "Quay lại danh sách đề", description: "Bỏ các thay đổi chưa lưu và quay lại danh sách đề?", confirmLabel: "Bỏ thay đổi", destructive: true}))) {onDirtyChange(false); onCancel();}}}><ArrowLeft className="size-4" aria-hidden="true" /></Button>
        <div className="min-w-0 space-y-1"><h2 className="text-lg font-semibold text-slate-900">{initial ? "Sửa đề OSCE" : "Tạo đề OSCE"}</h2><p className="break-words text-xs leading-5 text-slate-500">{dirty ? "Có thay đổi chưa lưu" : exam ? "Đã lưu bản nháp" : "Bản nháp mới"} · {exam?.published ? exam.status === "ACTIVE" ? "Đang hoạt động" : "Đang tạm dừng" : "Chưa phát hành"}</p></div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2" role="group" aria-label="Thao tác đề OSCE">
        <Button variant="outline" className="px-2 text-xs sm:px-2.5 sm:text-sm" disabled={busy || uncertain} onClick={() => void action("save")}><Save className="size-3.5" aria-hidden="true" />Lưu nháp</Button>
        <Button variant="outline" className="px-2 text-xs sm:px-2.5 sm:text-sm" disabled={busy || uncertain} onClick={() => void preview("DRAFT")}><Play className="size-3.5" aria-hidden="true" />Chạy thử</Button>
        <Button className="bg-[#0A3268] px-2 text-xs text-white hover:bg-blue-800 sm:px-2.5 sm:text-sm" disabled={busy || uncertain} onClick={async () => {if (await confirm({title: "Phát hành đề OSCE", description: "Lưu nội dung hiện tại và phát hành bản mới của đề?", confirmLabel: "Phát hành đề"})) void action("publish");}}><Send className="size-3.5" aria-hidden="true" />Phát hành</Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="Thao tác khác" title="Thao tác khác" disabled={busy}><MoreHorizontal className="size-4" aria-hidden="true" /></Button>} />
          <DropdownMenuContent align="end" className="w-64 border border-slate-200">
            <DropdownMenuItem disabled={busy || uncertain} onClick={() => void action("validate")}>Kiểm tra nguồn trạm</DropdownMenuItem>
            <DropdownMenuItem disabled={busy || uncertain || !exam?.published} onClick={() => void preview("PUBLISHED")}>Chạy thử bản phát hành</DropdownMenuItem>
            {exam && <><DropdownMenuSeparator /><DropdownMenuItem disabled={busy} onClick={() => void reload()}>Tải lại bản máy chủ</DropdownMenuItem></>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
    <Problem error={error} />
    {issues.filter(issue => !/^draft\.positions\.\d+\./.test(issue.path)).map((issue, i) => <p role="alert" key={i} className="text-sm text-red-700">{issue.message_vi}</p>)}
    {notice && <p role="status" className={`text-sm ${validation?.valid === false ? "text-amber-800" : "text-emerald-800"}`}>{notice}</p>}
    {uncertain && <p className="text-sm text-amber-800">Chưa xác nhận được phản hồi. {exam ? "Tải lại bản máy chủ trước khi tiếp tục." : "Quay lại danh sách để kiểm tra đề vừa lưu trước khi tạo lại."}</p>}
    {previewLink && <a href={previewLink} target="_blank" rel="noreferrer" className="inline-block text-sm text-blue-800 underline">Mở lượt chạy thử</a>}
    {exam?.published && <details className="border p-3 text-sm"><summary>Đề đang phát hành: {exam.published.title} · {specialties.find(s => s.code === exam.published?.specialty_code)?.name || "Chưa xác định chuyên ngành"} · {exam.published.positions.length} trạm</summary>
      <ol className="list-decimal pl-5">{exam.published.positions.map(p => <li key={p.id}>{p.station_type ? STATION_LABELS[p.station_type] : "Chưa chọn loại"} · {p.selection_mode === "FIXED" ? `Cố định: ${titles[`${p.station_type}:${p.station_id}`] || "Đã chọn trạm"}` : `Ngẫu nhiên từ ${p.bank_ids.map(id => banks.find(b => b._id === id)?.title || "Kho không còn tồn tại").join(", ")}`}</li>)}</ol>
    </details>}
    <fieldset disabled={busy || uncertain} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tên đề"><input className={fieldClass} value={draft.title} onChange={e => change({...draft, title: e.target.value})} /></Field>
        <Field label="Chuyên ngành của đề"><select className={fieldClass} value={draft.specialty_code || ""} onChange={async e => {
          const nextCode = e.target.value || null;
          if (draft.positions.some(p => p.station_id || p.bank_ids.length) && !(await confirm({"title": "Đổi chuyên ngành của đề", "description": "Đổi chuyên ngành sẽ bỏ các trạm cố định và bank đã chọn, giữ các vị trí. Tiếp tục?", "confirmLabel": "Đổi chuyên ngành", "destructive": true}))) return;
          change({...draft, specialty_code: nextCode, positions: draft.positions.map(p => ({...p, station_id: null, bank_ids: []}))});
        }}><option value="">Chọn chuyên ngành</option>{specialties.map(s => <option key={s.code} value={s.code}>{s.name} — {s.major_specialty}</option>)}</select></Field>
      </div>
      <Field label="Hướng dẫn chung"><textarea className={fieldClass} value={draft.instruction} onChange={e => change({...draft, instruction: e.target.value})} /></Field>
      {draft.positions.map((position, index) => <section key={position.id} aria-label={`Vị trí ${index + 1}`} className="space-y-3 border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Trạm {index + 1}</h3><div className="flex gap-2">
          <Button variant="outline" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Lên vị trí ${index + 1}`}>↑</Button>
          <Button variant="outline" disabled={index === draft.positions.length - 1} onClick={() => move(index, 1)} aria-label={`Xuống vị trí ${index + 1}`}>↓</Button>
          <Button variant="outline" onClick={async () => {if ((await confirm({"title": "Xóa vị trí khỏi đề", "description": "Xóa vị trí này khỏi đề? Trạm nguồn vẫn được giữ.", "confirmLabel": "Xóa vị trí", "destructive": true}))) change({...draft, positions: draft.positions.filter(p => p.id !== position.id)});}}>Xóa vị trí</Button>
        </div></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Loại trạm"><select className={fieldClass} value={position.station_type || ""} onChange={e => changeSelector(position, {station_type: (e.target.value || null) as StationKind | null})}><option value="">Chọn loại</option>{Object.entries(STATION_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
          <Field label="Cách chọn"><select className={fieldClass} value={position.selection_mode} onChange={e => changeSelector(position, {selection_mode: e.target.value as "FIXED" | "RANDOM"})}><option value="FIXED">Trạm cố định</option><option value="RANDOM">Ngẫu nhiên từ kho</option></select></Field>
          <Field label="Thời lượng riêng (giây, để trống dùng trạm nguồn)"><input type="number" min={1} step={1} className={fieldClass} value={position.time_limit_override ?? ""} onChange={e => {const value = e.target.value; if (!value || (Number.isSafeInteger(Number(value)) && Number(value) > 0)) positionChange(position.id, {time_limit_override: value ? Number(value) : null});}} /></Field>
        </div>
        {position.selection_mode === "FIXED" ? <div className="flex flex-wrap items-center gap-3"><span className="text-sm">{position.station_id ? titles[`${position.station_type}:${position.station_id}`] || "Đã chọn trạm" : "Chưa chọn trạm cố định"}</span><Button variant="outline" disabled={!draft.specialty_code || !position.station_type} onClick={() => setPickerId(position.id)}>Chọn trạm</Button>{position.station_id && <Button variant="outline" onClick={() => positionChange(position.id, {station_id: null})}>Bỏ chọn trạm</Button>}</div> : <div className="space-y-2">
          <p className="text-sm font-medium">Kho nguồn (chọn một hoặc nhiều)</p>
          {!draft.specialty_code ? <p className="text-sm">Chọn chuyên ngành trước.</p> : compatibleBanks.length === 0 ? <p className="text-sm">Chưa có kho cho chuyên ngành này. Tạo kho và trạm nguồn trước.</p> : <div className="grid gap-2 sm:grid-cols-2">{compatibleBanks.map(bank => <label key={bank._id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={position.bank_ids.includes(bank._id)} onChange={e => positionChange(position.id, {bank_ids: e.target.checked ? [...position.bank_ids, bank._id] : position.bank_ids.filter(id => id !== bank._id)})} />{bank.title}</label>)}</div>}
          <Button variant="outline" disabled={!position.station_type || !position.bank_ids.length} onClick={() => setPickerId(position.id)}>Xem nguồn ngẫu nhiên</Button>
          {position.station_type && position.bank_ids.length > 0 && <RandomSourceCount position={position} specialty={draft.specialty_code!} />}
          <p className="text-xs text-slate-500">Lưu quy tắc lấy nguồn; mỗi lượt thi sẽ phân lại từ các trạm đang sẵn sàng. Số nguồn từng vị trí chưa bảo đảm đủ cho toàn đề.</p>
        </div>}
        {validation?.availability.filter(a => a.position_id === position.id).map(a => <p key={a.position_id} className="text-sm">{a.candidate_count} trạm đủ điều kiện ở vị trí này khi kiểm tra.</p>)}
        {issues.filter(issue => issue.path.startsWith(`draft.positions.${index}.`)).map((issue, i) => <p role="alert" key={i} className="text-sm text-red-700">{issue.message_vi}</p>)}
      </section>)}
      <Button variant="outline" onClick={() => change({...draft, positions: [...draft.positions, {id: newObjectId(), station_type: null, selection_mode: "FIXED", station_id: null, bank_ids: [], time_limit_override: null}]})}>Thêm vị trí trạm</Button>
    </fieldset>
    {picker && <ExamSourcePicker key={picker.id} position={picker} specialty={draft.specialty_code!} banks={compatibleBanks} allBanks={banks} fixed={draft.positions.filter(p => p.id !== picker.id && p.selection_mode === "FIXED")} onClose={() => setPickerId(null)} onSelect={item => {positionChange(picker.id, {station_id: item.station_id}); setPickerId(null);}} onPreview3D={onPreview3D} />}
  </section>;
}

function RandomSourceCount({position, specialty}: {position: ExamPosition; specialty: string}) {
  const [result, setResult] = useState<{key: string; total?: number; error?: unknown} | null>(null);
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify({specialty_code: specialty, station_type: position.station_type, bank_ids: position.bank_ids, retry});
  useEffect(() => {
    let live = true;
    const {retry: unused, ...filters} = JSON.parse(key); void unused;
    fetchStationCatalog({...filters, eligible_only: true}).then(data => {if (live) setResult({key, total: data.total});})
      .catch(error => {if (live) setResult({key, error});});
    return () => {live = false;};
  }, [key]);
  if (result?.key !== key) return <p role="status" className="text-sm">Đang đếm nguồn…</p>;
  return result.error ? <div><Problem error={result.error} /><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Đếm lại nguồn</Button></div> : <p className="text-sm">{result.total} trạm đủ điều kiện trong các kho đã chọn (chưa trừ các vị trí khác).</p>;
}

function ExamSourcePicker({position, specialty, banks, allBanks, fixed, onClose, onSelect, onPreview3D}: {
  position: ExamPosition; specialty: string; banks: StationBankItem[]; allBanks: StationBankItem[]; fixed: ExamPosition[];
  onClose: () => void; onSelect: (item: CatalogStation) => void; onPreview3D: (item: CatalogStation) => void;
}) {
  const random = position.selection_mode === "RANDOM";
  const [filters, setFilters] = useState({q: "", bank_id: "", status: "", page: 1});
  const [result, setResult] = useState<{key: string; data?: CatalogPage; error?: unknown} | null>(null);
  const [retry, setRetry] = useState(0); const [detail, setDetail] = useState<CatalogStation | null>(null);
  const requestKey = JSON.stringify({filters, retry, specialty, type: position.station_type, banks: random ? position.bank_ids : []});
  useEffect(() => {
    let live = true;
    const state = JSON.parse(requestKey);
    fetchStationCatalog({...state.filters, specialty_code: state.specialty, station_type: state.type,
      ...(random ? {bank_id: undefined, bank_ids: state.banks, eligible_only: true} : {})})
      .then(data => {if (live) setResult({key: requestKey, data});})
      .catch(error => {if (live) setResult({key: requestKey, error});});
    return () => {live = false;};
  }, [requestKey, random]);
  const settled = result?.key === requestKey; const data = settled ? result.data : undefined;
  const editorProps = {banks: allBanks, stationId: detail?.station_id, readOnly: true, onSaved: () => {}, onCancel: () => setDetail(null)};
  return <Dialog open onOpenChange={open => {if (!open) onClose();}}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl"><DialogHeader><DialogTitle>{detail ? detail.title : random ? "Nguồn trạm ngẫu nhiên" : "Chọn trạm cố định"}</DialogTitle><DialogDescription>{random ? "Chỉ xem nguồn hiện tại. Đề lưu các bank đã chọn, không lưu kết quả bốc trạm." : "Chỉ chọn trạm đang hoạt động, sẵn sàng và đúng chuyên ngành, loại trạm."}</DialogDescription></DialogHeader>
    {detail ? <>
      {detail.station_type === "THEORY" && <TheoryStationEditor {...editorProps} />}
      {detail.station_type === "PATIENT_INTERVIEW" && <InterviewStationEditor {...editorProps} />}
      {detail.station_type === "VIDEO_CHECKPOINT" && <VideoStationEditor {...editorProps} />}
    </> : <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3"><Field label="Tìm trạm"><input className={fieldClass} value={filters.q} onChange={e => setFilters({...filters, q: e.target.value, page: 1})} /></Field>
        {!random && <><Field label="Lọc kho"><select className={fieldClass} value={filters.bank_id} onChange={e => setFilters({...filters, bank_id: e.target.value, page: 1})}><option value="">Tất cả kho cùng chuyên ngành</option>{banks.map(b => <option key={b._id} value={b._id}>{b.title}</option>)}</select></Field>
          <Field label="Lọc trạng thái"><select className={fieldClass} value={filters.status} onChange={e => setFilters({...filters, status: e.target.value, page: 1})}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang hoạt động</option><option value="INACTIVE">Tạm dừng</option></select></Field></>}
      </div>
      {!random && position.station_id && <p className="text-sm">Đã chọn một trạm cố định. Bộ lọc không thay đổi lựa chọn.</p>}
      {!settled ? <p role="status">Đang tải nguồn trạm…</p> : result.error ? <><Problem error={result.error} /><Button variant="outline" onClick={() => setRetry(value => value + 1)}>Tải lại nguồn</Button></> : <>
        <p className="text-sm">{data?.total || 0} trạm {random ? "đủ điều kiện trong nguồn" : "tìm thấy"} · Trang {filters.page}</p>
        {data?.items.length === 0 && <p className="text-sm">Không có trạm phù hợp bộ lọc.</p>}
        {data?.items.map(item => {
          const duplicate = fixed.some(p => p.station_type === item.station_type && p.station_id === item.station_id);
          const disabled = !item.ready_for_exam || duplicate;
          return <div key={`${item.station_type}:${item.station_id}`} className="flex flex-wrap items-center justify-between gap-3 border p-3"><div className="text-sm"><strong>{item.title}</strong><p>{STATION_LABELS[item.station_type]} · {item.bank_title} · {item.time_limit} giây · {item.max_score ?? "?"} điểm · {item.status === "ACTIVE" ? "Đang hoạt động" : item.status === "INACTIVE" ? "Tạm dừng" : "Đã xóa"}</p><p>{duplicate ? "Đã chọn cố định ở vị trí khác" : item.ready_for_exam ? "Sẵn sàng" : item.issues.map(i => i.message_vi).join("; ")}</p></div><div className="flex gap-2">
            <Button variant="outline" onClick={() => item.station_type === "CLINICAL_3D" ? onPreview3D(item) : setDetail(item)}>Xem nội dung</Button>
            {!random && <Button disabled={disabled} onClick={() => onSelect(item)}>{position.station_id === item.station_id ? "Đang chọn" : "Chọn trạm này"}</Button>}
          </div></div>;
        })}
        <div className="flex gap-2"><Button variant="outline" disabled={filters.page <= 1} onClick={() => setFilters({...filters, page: filters.page - 1})}>Trang trước</Button><Button variant="outline" disabled={!data || filters.page * data.page_size >= data.total} onClick={() => setFilters({...filters, page: filters.page + 1})}>Trang sau</Button></div>
      </>}
    </div>}
  </DialogContent></Dialog>;
}
