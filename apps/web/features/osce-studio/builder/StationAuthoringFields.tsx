"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, Film, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { fetchMediaChoices, fetchMediaDetail, fetchMediaUrl, fetchSourceStation, newObjectId, resumeMediaUpload, StudioError } from "../services/studio.api";
import type { PendingMediaUpload } from "../services/studio.api";
import type { MediaChoice, QuestionDraft, SourceStation, StationBankItem, StationKind } from "../types/studio.types";

export const fieldClass = "w-full border border-slate-200 bg-white p-2 text-sm rounded-none disabled:bg-slate-50";
export const authoringFieldClass = "min-h-10 w-full min-w-0 rounded-[3px] border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 disabled:text-slate-500 [&:is(textarea)]:min-h-24 [&:is(textarea)]:resize-y";
export const authoringClass = "min-w-0 space-y-5 rounded-[3px] border border-slate-200 bg-white p-4 sm:p-6 [&_button]:rounded-[3px]";
export const sectionClass = "min-w-0 space-y-4 rounded-[3px] border border-slate-200 p-4 sm:p-5";
export interface AuthoringProps { banks: StationBankItem[]; bankId?: string; stationId?: string; readOnly?: boolean; onSaved: () => void; onCancel: () => void; onDirtyChange?: (dirty: boolean) => void }
export function Field({label, children}: {label: string; children: React.ReactNode}) {
  const id = useId();
  return <div className="min-w-0 space-y-1.5 text-sm font-medium text-slate-700"><label htmlFor={id}>{label}</label>{React.isValidElement<{id?: string}>(children) ? React.cloneElement(children, {id}) : children}</div>;
}
export function Problem({error}: {error: unknown}) {
  if (!error) return null;
  return <div role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">
    {error instanceof Error ? error.message : String(error)}
    {error instanceof StudioError && error.issues.length > 0 && <ul className="mt-2 list-disc pl-5">{error.issues.map((issue, index) => <li key={index}>{issue.path}: {issue.message_vi}</li>)}</ul>}
  </div>;
}
export const durationText = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
export function durationSeconds(text: string, allowZero = false) {
  if (!/^\d+:[0-5]\d$/.test(text)) throw new Error("Thời gian cần theo phút:giây, ví dụ 04:00.");
  const [minutes, seconds] = text.split(":").map(Number); const value = minutes * 60 + seconds;
  if (!Number.isSafeInteger(value) || (allowZero ? value < 0 : value <= 0)) throw new Error("Thời gian chưa hợp lệ.");
  return value;
}
export function useStationForm(props: AuthoringProps, kind: StationKind, onLoaded?: (row: SourceStation) => void) {
  const onDirtyChange = props.onDirtyChange;
  const [id, setId] = useState(props.stationId);
  const [title, setTitle] = useState(""); const [bankId, setBankId] = useState(props.bankId || "");
  const [time, setTime] = useState("04:00"); const [status, setStatus] = useState("INACTIVE");
  const [detail, setDetail] = useState<SourceStation | null>(null);
  const [loading, setLoading] = useState(Boolean(props.stationId)); const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<unknown>(null); const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false); const [uncertain, setUncertain] = useState(false); const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!props.stationId) return;
    let live = true;
    fetchSourceStation(kind, props.stationId).then(row => {
      if (!live) return; setDetail(row); setTitle(row.title); setBankId(row.station_bank_id); setTime(durationText(row.time_limit)); setStatus(row.status);
      onLoaded?.(row);
    }).catch(error => live && setError(error)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [kind, props.stationId, reload, onLoaded]);
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", guard); return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const selectedBankId = props.banks.some(bank => bank._id === bankId) ? bankId : "";
  function commonPayload() {
    if (!title.trim() || !selectedBankId) throw new Error("Nhập tên trạm và chọn kho.");
    return {title: title.trim(), station_bank_id: selectedBankId, time_limit: durationSeconds(time)};
  }
  return {id, setId, title, setTitle, bankId: selectedBankId, setBankId, time, setTime, status, setStatus, detail, loading, saving, setSaving, uploading, setUploading, error, setError,
    notice, setNotice, dirty, setDirty, uncertain, setUncertain, commonPayload, retryLoad: () => {setLoading(true); setError(null); setReload(value => value + 1);}};
}
export type StationFormState = ReturnType<typeof useStationForm>;
export function StationBankSelect({banks, value, onChange, allowLegacyId, id}: {
  banks: StationBankItem[]; value: string; onChange: (value: string) => void; allowLegacyId?: string; id?: string;
}) {
  const selected = banks.find(bank => bank._id === value);
  return <div className="min-w-0 space-y-1.5">
    <select id={id} required className={authoringFieldClass} value={value} onChange={event => onChange(event.target.value)}>
      <option value="">Chọn kho trạm</option>
      {banks.map(bank => <option key={bank._id} value={bank._id} disabled={!bank.mapped && bank._id !== allowLegacyId}>
        {bank.title}{banks.some(other => other._id !== bank._id && other.title === bank.title) ? ` — ${bank.specialty_name || bank.specialty || "Chưa gán chuyên ngành"}` : ""}
      </option>)}
    </select>
    {selected && <p className={`break-words text-xs font-normal ${selected.mapped ? "text-slate-500" : "text-amber-700"}`}>
      {selected.mapped ? `Chuyên ngành: ${selected.specialty_name || selected.specialty}` : "Kho chưa được gán chuyên ngành hợp lệ."}
    </p>}
  </div>;
}
export function StationHeader({form, props, computedTime}: {form: StationFormState; props: AuthoringProps; computedTime?: string}) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  return <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_180px]">{confirmationDialog}
    <Field label="Tên trạm"><input required className={authoringFieldClass} value={form.title} onChange={e => form.setTitle(e.target.value)} /></Field>
    <Field label="Kho trạm"><StationBankSelect banks={props.banks} value={form.bankId} allowLegacyId={props.stationId ? form.detail?.station_bank_id : undefined} onChange={async nextBank => {
      const wasDirty = form.dirty;
      if (form.id && nextBank !== form.bankId && !(await confirm({"title": "Đổi kho của trạm", "description": "Đổi kho có thể ảnh hưởng chuyên ngành và các đề đang dùng trạm. Tiếp tục?", "confirmLabel": "Đổi kho", "destructive": false}))) {form.setDirty(wasDirty); return;}
      form.setBankId(nextBank); form.setDirty(true);
    }} /></Field>
    <Field label="Thời lượng (phút:giây)"><input required readOnly={computedTime !== undefined} pattern="[0-9]+:[0-5][0-9]" className={authoringFieldClass} value={computedTime ?? form.time} onChange={e => form.setTime(e.target.value)} /></Field>
  </div>;
}
export function StationActions({form, props, save, maximum}: {form: StationFormState; props: AuthoringProps; save: (activate: boolean) => void; maximum: number}) {
  return <div className="space-y-3 border-b border-slate-200 pb-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
    <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600"><strong className="rounded-[3px] bg-blue-50 px-2.5 py-1 text-[#0A3268]">{Number.isFinite(maximum) ? `${maximum} điểm` : "Điểm chưa hợp lệ"}</strong><span>{form.status === "ACTIVE" ? "Đang hoạt động" : "Chưa kích hoạt / Tạm dừng"}</span></p>
    <div className="flex flex-wrap gap-2">
      {!props.readOnly && <><Button type="button" className="h-9 bg-[#0A3268] text-white hover:bg-blue-900" disabled={form.saving || form.uploading || form.loading || form.uncertain} onClick={() => save(false)}>{form.saving ? "Đang lưu…" : "Lưu nội dung"}</Button>
        <Button type="button" className="h-9" variant="outline" disabled={form.saving || form.uploading || form.loading || form.uncertain} onClick={() => save(true)}>Lưu và kích hoạt</Button></>}
      <Button type="button" className="h-9" variant="outline" disabled={form.saving} onClick={props.onCancel}>Quay lại kho</Button>
      {Boolean(form.error) && !form.detail && props.stationId && <Button type="button" variant="outline" onClick={form.retryLoad}>Tải lại nội dung</Button>}
    </div>
    </div>
    <Problem error={form.error} />
    {form.notice && <p role="status" className="text-sm text-emerald-800">{form.notice}</p>}
    {form.uncertain && <p className="text-sm text-amber-800">Chưa xác nhận được thao tác tạo. Mở kho kiểm tra trước khi tạo lại để tránh trùng dữ liệu.</p>}
  </div>;
}
function VideoMediaPicker({value, onSelect, onClose}: {value?: string | null; onSelect: (item: MediaChoice) => void; onClose: () => void}) {
  const [filters, setFilters] = useState({q: "", page: 1});
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{key: string; items?: MediaChoice[]; total?: number; error?: unknown}>();
  const [active, setActive] = useState<MediaChoice | null>(null);
  const [preview, setPreview] = useState<{id: string; url?: string; error?: unknown}>();
  const [previewRetry, setPreviewRetry] = useState(0);
  const requestKey = JSON.stringify([filters, retry]);
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchMediaChoices("VIDEO", filters.q, filters.page, controller.signal)
        .then(data => {if (live) setResult({key: requestKey, ...data});})
        .catch(error => {if (live) setResult({key: requestKey, error});});
    }, 200);
    return () => {live = false; clearTimeout(timer); controller.abort();};
  }, [filters.q, filters.page, requestKey]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    fetchMediaUrl(active.id).then(url => {if (live) setPreview({id: active.id, url});})
      .catch(error => {if (live) setPreview({id: active.id, error});});
    return () => {live = false;};
  }, [active, previewRetry]);
  const settled = result?.key === requestKey;
  const currentPreview = preview?.id === active?.id ? preview : undefined;
  function filter(q: string, page = 1) {setFilters({q, page}); setActive(null); setPreview(undefined);}
  return <Dialog open onOpenChange={open => {if (!open) onClose();}}>
    <DialogContent className="flex h-[85dvh] max-h-[850px] w-[calc(100vw-24px)] max-w-[1100px] flex-col gap-0 overflow-hidden rounded-[3px] bg-white p-0 transition-none sm:max-w-[1100px] [&_button]:rounded-[3px]">
      <DialogHeader className="shrink-0 border-b border-slate-200 p-4 pr-12"><DialogTitle>Chọn video cho trạm</DialogTitle><DialogDescription>Tìm video và xem trước nội dung để chọn cho trạm thi.</DialogDescription></DialogHeader>
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[42%_58%]">
        <div className={`${active ? "hidden lg:flex" : "flex"} min-h-0 flex-col border-slate-200 lg:border-r`}>
          <div className="shrink-0 border-b border-slate-200 bg-slate-50 p-4"><label className="relative block"><span className="sr-only">Tìm video</span><Search aria-hidden="true" className="absolute left-3 top-3 size-4 text-slate-400" /><input autoComplete="off" className={`${authoringFieldClass} pl-9`} placeholder="Tìm theo tên video" value={filters.q} onChange={event => filter(event.target.value)} /></label></div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3" aria-label="Danh sách video">
            {!settled ? <p role="status" className="flex items-center gap-2 p-3 text-sm text-slate-500"><Loader2 aria-hidden="true" className="size-4 animate-spin" />Đang tải video…</p> : result.error ? <div className="space-y-3 p-3"><p role="alert" className="text-sm text-amber-800">Chưa tải được danh sách video.</p><Button type="button" variant="outline" onClick={() => setRetry(count => count + 1)}>Tải lại danh sách</Button></div> : <>
              <p className="px-1 pb-3 text-xs text-slate-500">{result.total || 0} video tìm thấy</p>
              {result.items?.length === 0 && <p className="p-3 text-sm text-slate-500">Không có video phù hợp.</p>}
              <ul className="space-y-2">{result.items?.map(item => <li key={item.id}><button type="button" aria-label={`Xem video ${item.original_filename}`} aria-pressed={active?.id === item.id} className={`flex w-full items-start gap-3 border p-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${active?.id === item.id ? "border-blue-300 bg-blue-50" : "border-slate-200 hover:bg-slate-50"}`} onClick={() => {if (active?.id !== item.id) {setPreview(undefined); setActive(item);}}}>
                <span className="flex size-10 shrink-0 items-center justify-center bg-slate-100 text-slate-500"><Film aria-hidden="true" className="size-5" /></span><span className="min-w-0 space-y-1"><span className="block break-all text-sm font-medium text-slate-900">{item.original_filename}</span><span className="block text-xs text-slate-500">{(item.size_bytes / 1024 / 1024).toLocaleString("vi-VN", {maximumFractionDigits: 1})} MB{item.id === value ? " · Đang dùng cho trạm" : ""}</span></span>
              </button></li>)}</ul>
            </>}
          </div>
          <nav aria-label="Phân trang video" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-3 text-xs text-slate-500"><span>Trang {filters.page}{settled && !result.error ? ` / ${Math.max(1, Math.ceil((result.total || 0) / 20))}` : ""}</span><div className="flex gap-2"><Button type="button" variant="outline" size="sm" disabled={filters.page <= 1} onClick={() => filter(filters.q, filters.page - 1)}>Trang trước</Button><Button type="button" variant="outline" size="sm" disabled={!settled || Boolean(result.error) || filters.page * 20 >= (result.total || 0)} onClick={() => filter(filters.q, filters.page + 1)}>Trang sau</Button></div></nav>
        </div>
        <div className={`${active ? "flex" : "hidden lg:flex"} min-h-0 flex-col`}>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {active ? <><Button type="button" variant="ghost" className="-ml-2 lg:hidden" onClick={() => {setActive(null); setPreview(undefined);}}><ArrowLeft aria-hidden="true" className="size-4" />Quay lại danh sách</Button><h3 className="break-all text-base font-semibold">{active.original_filename}</h3>
              {currentPreview?.error ? <div className="space-y-3"><p role="alert" className="text-sm text-amber-800">Chưa mở được video xem trước.</p><Button type="button" variant="outline" onClick={() => {setPreview(undefined); setPreviewRetry(count => count + 1);}}>Tải lại video</Button></div> : currentPreview?.url ? <video key={active.id + previewRetry} src={currentPreview.url} controls preload="metadata" className="aspect-video w-full bg-slate-900 object-contain" onError={() => setPreview(current => current?.id === active.id ? {id: active.id, error: new Error("Không mở được video.")} : current)} /> : <p role="status" className="text-sm text-slate-500">Đang mở video…</p>}
              <p className="text-xs leading-5 text-slate-500">Chọn video sẽ giữ lại các mốc câu hỏi đang soạn để bạn rà lại.</p>
            </> : <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-slate-400"><Film aria-hidden="true" className="size-10" /><p className="text-sm">Chọn một video để xem trước.</p></div>}
          </div>
          <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 p-3"><Button type="button" variant="outline" onClick={onClose}>Đóng</Button><Button type="button" className="bg-[#0A3268] text-white hover:bg-blue-900" disabled={!active || !settled || Boolean(result?.error) || !currentPreview?.url || Boolean(currentPreview.error)} onClick={() => {if (active) onSelect(active);}}>Dùng video này</Button></div>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
export function MediaField({value, mediaType, onChange, category = "station_resource", onUrl, onBusyChange, label = "Tài nguyên", allowExisting = true}: {
  value: string | null | undefined; mediaType: string; onChange: (id: string | null) => void; category?: "patient_avatar" | "station_resource";
  onUrl?: (url: string) => void; label?: string; allowExisting?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [choices, setChoices] = useState<MediaChoice[]>([]); const [total, setTotal] = useState(0);
  const [q, setQ] = useState(""); const [page, setPage] = useState(1); const [show, setShow] = useState(false);
  const [error, setError] = useState<unknown>(null); const [busy, setBusy] = useState(false); const [step, setStep] = useState("");
  const [media, setMedia] = useState<(MediaChoice & {preview_url: string}) | null>(null);
  const pending = useRef<PendingMediaUpload | null>(null);
  const [retryAvailable, setRetryAvailable] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {if (!value) return; let live = true; fetchMediaDetail(value).then(item => live && setMedia(item)).catch(error => live && setError(error)); return () => {live = false;};}, [value]);
  useEffect(() => {
    if (!show || mediaType === "VIDEO" || !allowExisting) return; let live = true;
    fetchMediaChoices(mediaType, q, page).then(result => {if (live) {setChoices(result.items); setTotal(result.total);}}).catch(error => live && setError(error));
    return () => { live = false; };
  }, [show, mediaType, q, page, reload, allowExisting]);
  useEffect(() => {
    if (!value || !onUrl) return; let live = true;
    fetchMediaUrl(value).then(url => live && onUrl(url)).catch(error => live && setError(error));
    return () => { live = false; };
  }, [value, onUrl]);
  async function upload() {
    if (!pending.current || busy) return; setBusy(true); onBusyChange?.(true); setError(null);
    try {const asset = await resumeMediaUpload(pending.current, setStep); onChange(asset.id); setStep(`Đã tải: ${asset.original_filename}`); pending.current = null; setRetryAvailable(false);}
    catch (error) { setError(error); } finally { setBusy(false); onBusyChange?.(false); }
  }
  return <div className="min-w-0 space-y-3 rounded-[3px] border border-slate-200 bg-slate-50/60 p-3">
    <p className="text-sm font-medium">{label} {value ? "· Đã chọn tài nguyên" : ""}</p>
    {value && media?.id === value && <p className="break-all text-xs text-slate-500">{media.original_filename}</p>}
    {mediaType === "IMAGE" && value && media?.id === value && media.preview_url && <Image unoptimized width={320} height={180} src={media.preview_url} alt={media.original_filename} className="max-h-40 max-w-full rounded-[3px] object-contain" />}
    <div className="flex flex-wrap items-center gap-2"><label className="relative inline-flex min-h-8 cursor-pointer items-center rounded-[3px] border border-slate-200 bg-white px-2.5 py-1 text-sm font-medium focus-within:ring-2 focus-within:ring-blue-200">{busy ? step : "Tải lên"}<input aria-label={`Tải lên ${label}`} className="sr-only" type="file" disabled={busy}
      accept={mediaType === "VIDEO" ? "video/*" : "image/*"} onChange={event => {
        const file = event.target.files?.[0]; if (!file) return;
        pending.current = {file, mediaType, category, mime: file.type || (mediaType === "VIDEO" ? "video/mp4" : "image/png")}; setRetryAvailable(true); void upload(); event.target.value = "";
      }} /></label>{" "}
    {allowExisting && <Button type="button" variant="outline" disabled={busy} onClick={() => setShow(value => !value)}>Chọn đã có</Button>}{" "}
    {value && onUrl && <Button type="button" variant="outline" disabled={busy} onClick={() => {onUrl(""); fetchMediaUrl(value).then(onUrl).catch(setError);}}>Mở lại tài nguyên</Button>}{" "}
    {value && <Button type="button" variant="outline" disabled={busy} onClick={() => {onChange(null); onUrl?.(""); setStep("");}}>Bỏ liên kết</Button>}</div>
    {step && !busy && <p role="status" className="text-sm">{step}</p>}
    <Problem error={error} />{Boolean(error) && retryAvailable && <Button type="button" variant="outline" disabled={busy} onClick={() => void upload()}>Thử lại bước tải</Button>}
    {show && allowExisting && mediaType === "VIDEO" && <VideoMediaPicker value={value} onClose={() => setShow(false)} onSelect={item => {onChange(item.id); setStep(`Đã chọn: ${item.original_filename}`); setShow(false);}} />}
    {show && allowExisting && mediaType !== "VIDEO" && <div className="space-y-2"><input aria-label={`Tìm ${label}`} className={authoringFieldClass} placeholder="Tìm tên tệp" value={q} onChange={e => {setQ(e.target.value); setPage(1);}} />
      {choices.map(item => <button type="button" className="block w-full break-all rounded-[3px] border bg-white p-2 text-left text-sm hover:border-blue-300" key={item.id} onClick={() => {onChange(item.id); setStep(`Đã chọn: ${item.original_filename}`); setShow(false);}}>{item.original_filename}</button>)}
      {!choices.length && <p className="text-sm text-slate-500">Chưa có tài nguyên phù hợp.</p>}
      <div className="flex flex-wrap gap-3 text-sm"><button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Trước</button><span>Trang {page} · {total} tệp</span><button type="button" disabled={page * 20 >= total} onClick={() => setPage(value => value + 1)}>Sau</button><button type="button" onClick={() => {setError(null); setReload(value => value + 1);}}>Tải lại</button></div>
    </div>}
  </div>;
}
export function newQuestion(): QuestionDraft { return {_id: newObjectId(), question_content: "", accepted_answers: [""], score: 1, explanation: "", media_asset_id: null}; }
export function QuestionFields({question, onChange}: {question: QuestionDraft; onChange: (question: QuestionDraft) => void}) {
  return <div className="space-y-3">
    <Field label="Nội dung câu hỏi"><textarea className={authoringFieldClass} required value={question.question_content} onChange={e => onChange({...question, question_content: e.target.value})} /></Field>
    <div className="space-y-2"><p className="text-sm font-medium">Các đáp án được chấp nhận</p>{question.accepted_answers.map((answer, index) => <div key={index} className="flex gap-2">
      <input aria-label={`Đáp án ${index + 1}`} className={authoringFieldClass} value={answer} onChange={e => onChange({...question, accepted_answers: question.accepted_answers.map((value, i) => i === index ? e.target.value : value)})} />
      <Button type="button" variant="outline" className="h-10" onClick={() => onChange({...question, accepted_answers: question.accepted_answers.filter((_, i) => i !== index)})}>Bỏ</Button>
    </div>)}<Button type="button" variant="outline" onClick={() => onChange({...question, accepted_answers: [...question.accepted_answers, ""]})}>Thêm đáp án</Button></div>
    <div className="grid items-start gap-3 sm:grid-cols-[120px_minmax(0,1fr)]"><Field label="Điểm câu hỏi"><input type="number" min="0.01" step="any" className={authoringFieldClass} value={question.score} onChange={e => onChange({...question, score: Number(e.target.value)})} /></Field>
    <Field label="Giải thích đáp án"><textarea className={authoringFieldClass} value={question.explanation || ""} onChange={e => onChange({...question, explanation: e.target.value})} /></Field></div>
  </div>;
}
