"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { fetchMediaChoices, fetchMediaDetail, fetchMediaUrl, fetchSourceStation, newObjectId, resumeMediaUpload, StudioError } from "../services/studio.api";
import type { PendingMediaUpload } from "../services/studio.api";
import type { MediaChoice, QuestionDraft, SourceStation, StationBankItem, StationKind } from "../types/studio.types";

export const fieldClass = "w-full border border-slate-200 bg-white p-2 text-sm rounded-none disabled:bg-slate-50";
export interface AuthoringProps { banks: StationBankItem[]; bankId?: string; stationId?: string; readOnly?: boolean; onSaved: () => void; onCancel: () => void; onDirtyChange?: (dirty: boolean) => void }
export function Field({label, children}: {label: string; children: React.ReactNode}) {
  const id = useId();
  return <div className="block space-y-1 text-sm font-medium text-slate-700"><label htmlFor={id}>{label}</label>{React.isValidElement<{id?: string}>(children) ? React.cloneElement(children, {id}) : children}</div>;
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
  function commonPayload() {
    if (!title.trim() || !(bankId || props.bankId)) throw new Error("Nhập tên trạm và chọn kho.");
    return {title: title.trim(), station_bank_id: bankId || props.bankId, time_limit: durationSeconds(time)};
  }
  return {id, setId, title, setTitle, bankId: bankId || props.bankId || "", setBankId, time, setTime, status, setStatus, detail, loading, saving, setSaving, uploading, setUploading, error, setError,
    notice, setNotice, dirty, setDirty, uncertain, setUncertain, commonPayload, retryLoad: () => {setLoading(true); setError(null); setReload(value => value + 1);}};
}
export type StationFormState = ReturnType<typeof useStationForm>;
export function StationHeader({form, props}: {form: StationFormState; props: AuthoringProps}) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  return <div className="grid gap-4 sm:grid-cols-3">{confirmationDialog}
    <Field label="Tên trạm"><input required className={fieldClass} value={form.title} onChange={e => form.setTitle(e.target.value)} /></Field>
    <Field label="Kho trạm"><select required className={fieldClass} value={form.bankId} onChange={async e => {
      const nextBank = e.target.value; const wasDirty = form.dirty;
      if (form.id && nextBank !== form.bankId && !(await confirm({"title": "Đổi kho của trạm", "description": "Đổi kho có thể ảnh hưởng chuyên ngành và các đề đang dùng trạm. Tiếp tục?", "confirmLabel": "Đổi kho", "destructive": false}))) {form.setDirty(wasDirty); return;}
      form.setBankId(nextBank); form.setDirty(true);
    }}><option value="">Chọn kho có chuyên ngành</option>{props.banks.map(bank => <option key={bank._id} value={bank._id} disabled={!bank.mapped && bank._id !== form.bankId}>
      {bank.title} — {bank.specialty_name || bank.specialty || "Chưa gán chuyên ngành"}{!bank.mapped ? " (chưa gán mã)" : ""}
    </option>)}</select></Field>
    <Field label="Thời lượng (phút:giây)"><input required pattern="[0-9]+:[0-5][0-9]" className={fieldClass} value={form.time} onChange={e => form.setTime(e.target.value)} /></Field>
  </div>;
}
export function StationFooter({form, props, save, maximum}: {form: StationFormState; props: AuthoringProps; save: (activate: boolean) => void; maximum: number}) {
  return <div className="space-y-3 border-t pt-4">
    <p className="text-sm">Tổng điểm theo nội dung: <strong>{Number.isFinite(maximum) ? maximum : "Chưa hợp lệ"}</strong> · {form.status === "ACTIVE" ? "Đang hoạt động" : "Chưa kích hoạt / Tạm dừng"}</p>
    <Problem error={form.error} />
    {form.notice && <p role="status" className="text-sm text-emerald-800">{form.notice}</p>}
    {form.uncertain && <p className="text-sm text-amber-800">Chưa xác nhận được thao tác tạo. Mở kho kiểm tra trước khi tạo lại để tránh trùng dữ liệu.</p>}
    <div className="flex flex-wrap gap-2">
      {!props.readOnly && <><Button type="button" disabled={form.saving || form.uploading || form.loading || form.uncertain} onClick={() => save(false)}>{form.saving ? "Đang lưu…" : "Lưu nội dung"}</Button>
        <Button type="button" variant="outline" disabled={form.saving || form.uploading || form.loading || form.uncertain} onClick={() => save(true)}>Lưu và kích hoạt</Button></>}
      <Button type="button" variant="outline" disabled={form.saving} onClick={props.onCancel}>Quay lại kho</Button>
      {Boolean(form.error) && !form.detail && props.stationId && <Button type="button" variant="outline" onClick={form.retryLoad}>Tải lại nội dung</Button>}
    </div>
  </div>;
}
export function MediaField({value, mediaType, onChange, category = "station_resource", onUrl, onBusyChange, label = "Tài nguyên"}: {
  value: string | null | undefined; mediaType: string; onChange: (id: string | null) => void; category?: "patient_avatar" | "station_resource";
  onUrl?: (url: string) => void; label?: string;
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
    if (!show) return; let live = true;
    fetchMediaChoices(mediaType, q, page).then(result => {if (live) {setChoices(result.items); setTotal(result.total);}}).catch(error => live && setError(error));
    return () => { live = false; };
  }, [show, mediaType, q, page, reload]);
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
  return <div className="space-y-2 border border-slate-200 p-3">
    <p className="text-sm font-medium">{label} {value ? "· Đã chọn tài nguyên" : ""}</p>
    {value && media?.id === value && <p className="text-xs text-slate-500">{media.original_filename}</p>}
    {value && media?.id === value && media.preview_url && <Image unoptimized width={320} height={180} src={media.preview_url} alt={media.original_filename} className="max-h-40 max-w-full object-contain" />}
    <label className="inline-flex cursor-pointer border bg-white px-3 py-2 text-sm">{busy ? step : "Tải lên"}<input aria-label={`Tải lên ${label}`} className="sr-only" type="file" disabled={busy}
      accept={mediaType === "VIDEO" ? "video/*" : "image/*"} onChange={event => {
        const file = event.target.files?.[0]; if (!file) return;
        pending.current = {file, mediaType, category, mime: file.type || (mediaType === "VIDEO" ? "video/mp4" : "image/png")}; setRetryAvailable(true); void upload(); event.target.value = "";
      }} /></label>{" "}
    <Button type="button" variant="outline" disabled={busy} onClick={() => setShow(value => !value)}>Chọn đã có</Button>{" "}
    {value && onUrl && <Button type="button" variant="outline" disabled={busy} onClick={() => {onUrl(""); fetchMediaUrl(value).then(onUrl).catch(setError);}}>Mở lại tài nguyên</Button>}{" "}
    {value && <Button type="button" variant="outline" disabled={busy} onClick={() => {onChange(null); onUrl?.(""); setStep("");}}>Bỏ liên kết</Button>}
    {step && !busy && <p role="status" className="text-sm">{step}</p>}
    <Problem error={error} />{Boolean(error) && retryAvailable && <Button type="button" variant="outline" disabled={busy} onClick={() => void upload()}>Thử lại bước tải</Button>}
    {show && <div className="space-y-2"><input aria-label={`Tìm ${label}`} className={fieldClass} placeholder="Tìm tên tệp" value={q} onChange={e => {setQ(e.target.value); setPage(1);}} />
      {choices.map(item => <button type="button" className="block w-full border p-2 text-left text-sm" key={item.id} onClick={() => {onChange(item.id); setStep(`Đã chọn: ${item.original_filename}`); setShow(false);}}>{item.original_filename}</button>)}
      {!choices.length && <p className="text-sm text-slate-500">Chưa có tài nguyên phù hợp.</p>}
      <div className="flex gap-3 text-sm"><button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Trước</button><span>Trang {page} · {total} tệp</span><button type="button" disabled={page * 20 >= total} onClick={() => setPage(value => value + 1)}>Sau</button><button type="button" onClick={() => {setError(null); setReload(value => value + 1);}}>Tải lại</button></div>
    </div>}
  </div>;
}
export function newQuestion(): QuestionDraft { return {_id: newObjectId(), question_content: "", accepted_answers: [""], score: 1, explanation: "", media_asset_id: null}; }
export function QuestionFields({question, onChange}: {question: QuestionDraft; onChange: (question: QuestionDraft) => void}) {
  return <div className="space-y-3">
    <Field label="Nội dung câu hỏi"><textarea className={fieldClass} required value={question.question_content} onChange={e => onChange({...question, question_content: e.target.value})} /></Field>
    <div className="space-y-2"><p className="text-sm font-medium">Các đáp án được chấp nhận</p>{question.accepted_answers.map((answer, index) => <div key={index} className="flex gap-2">
      <input aria-label={`Đáp án ${index + 1}`} className={fieldClass} value={answer} onChange={e => onChange({...question, accepted_answers: question.accepted_answers.map((value, i) => i === index ? e.target.value : value)})} />
      <Button type="button" variant="outline" onClick={() => onChange({...question, accepted_answers: question.accepted_answers.filter((_, i) => i !== index)})}>Bỏ</Button>
    </div>)}<Button type="button" variant="outline" onClick={() => onChange({...question, accepted_answers: [...question.accepted_answers, ""]})}>Thêm đáp án</Button></div>
    <Field label="Điểm câu hỏi"><input type="number" min="0.01" step="any" className={fieldClass} value={question.score} onChange={e => onChange({...question, score: Number(e.target.value)})} /></Field>
    <Field label="Giải thích đáp án"><textarea className={fieldClass} value={question.explanation || ""} onChange={e => onChange({...question, explanation: e.target.value})} /></Field>
  </div>;
}
