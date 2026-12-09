"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirmDialog } from "@/components/common/ConfirmDialog";
import { newObjectId, saveSourceStation, setSourceStatus, sourceId, studioRequest, StudioError } from "../services/studio.api";
import type { PatientDraft, RubricDraft } from "../types/studio.types";
import { authoringClass, AuthoringProps, Field, authoringFieldClass as fieldClass, MediaField, Problem, sectionClass, StationActions, StationHeader, useStationForm } from "./StationAuthoringFields";

const EMPTY_PATIENT: PatientDraft = {name: "", age: 30, gender: "MALE", patient_group: "", avt_id: null, description: "", chief_complaint: "", history_of_present_illness: "", personal_history: "", social_history: "", family_history: "", review_of_systems: "", diagnosis: ""};
const PRIVATE_FIELDS: [keyof PatientDraft, string][] = [["chief_complaint", "Lý do đến khám"], ["history_of_present_illness", "Bệnh sử"], ["personal_history", "Tiền sử bản thân"], ["social_history", "Thói quen / xã hội"], ["family_history", "Tiền sử gia đình"], ["review_of_systems", "Thông tin các cơ quan"], ["diagnosis", "Chẩn đoán nền"]];
type PatientRecord = PatientDraft & {_id?: string; id?: string};
export function InterviewStationEditor(props: AuthoringProps) {
  const {confirm, confirmationDialog} = useConfirmDialog();
  const form = useStationForm(props, "PATIENT_INTERVIEW");
  const setFormError = form.setError;
  const [patient, setPatient] = useState<PatientDraft>({...EMPTY_PATIENT}); const [patientId, setPatientId] = useState<string>();
  const [patientTouched, setPatientTouched] = useState(false); const [editPatient, setEditPatient] = useState(true);
  const [instruction, setInstruction] = useState(""); const [opening, setOpening] = useState("");
  const [rubrics, setRubrics] = useState<RubricDraft[]>([]); const [deleted, setDeleted] = useState<string[]>([]);
  const acknowledged = useRef(new Map<string, string>());
  const [profiles, setProfiles] = useState<PatientRecord[]>([]); const [search, setSearch] = useState("");
  const [page, setPage] = useState(1); const [profileTotal, setProfileTotal] = useState(0); const [showProfiles, setShowProfiles] = useState(false);
  const [dependenciesLoading, setDependenciesLoading] = useState(Boolean(props.stationId)); const [dependencyError, setDependencyError] = useState<unknown>(null); const [retry, setRetry] = useState(0);
  function applyProfile(row: PatientRecord) {
    const normalized = {...EMPTY_PATIENT};
    for (const key of Object.keys(normalized) as (keyof PatientDraft)[]) {
      const value = row[key]; if (value !== null && value !== undefined) Object.assign(normalized, {[key]: value});
    }
    setPatient(normalized); setPatientId(sourceId(row)); setPatientTouched(false); setEditPatient(false);
  }
  useEffect(() => {
    if (!form.detail?.patient_profile_id) return;
    let live = true;
    Promise.all([studioRequest<PatientRecord>(`patient-profiles/${form.detail.patient_profile_id}`), studioRequest<(Omit<RubricDraft, "localKey"> & {_id: string})[]>(`rubrics?station_id=${props.stationId}`)])
      .then(([profile, criteria]) => {if (!live) return; applyProfile(profile); setRubrics(criteria.map(row => ({...row, description: row.description || "", localKey: row._id}))); setInstruction(form.detail!.instruction || ""); setOpening(form.detail!.opening_message || "");})
      .catch(error => live && setDependencyError(error)).finally(() => live && setDependenciesLoading(false));
    return () => { live = false; };
  }, [form.detail, props.stationId, retry]);
  useEffect(() => {
    if (!showProfiles) return; let live = true;
    studioRequest<{data: PatientRecord[]; total_records: number}>(`patient-profiles?${new URLSearchParams({q: search, page: String(page), page_size: "20"})}`)
      .then(result => {if (live) {setProfiles(result.data); setProfileTotal(result.total_records);}}).catch(error => live && setFormError(error));
    return () => { live = false; };
  }, [showProfiles, search, page, setFormError]);
  function patchPatient(patch: Partial<PatientDraft>) {setPatient(row => ({...row, ...patch})); setPatientTouched(true); form.setDirty(true);}
  async function save(activate: boolean) {
    if (form.saving) return; let id = form.id; let creating = false;
    form.setSaving(true); form.setError(null); form.setNotice("");
    try {
      const common = form.commonPayload(); let profileId = patientId;
      if (!profileId || patientTouched) {
        if (profileId && !editPatient) throw new Error("Bật chỉnh sửa hồ sơ trước khi ghi thay đổi.");
        creating = !profileId;
        const row = await studioRequest<PatientRecord>(`patient-profiles${profileId ? `/${profileId}` : ""}`, profileId ? "PUT" : "POST", patient);
        profileId = sourceId(row); setPatientId(profileId); setPatientTouched(false); creating = false;
      }
      form.setNotice("Đã lưu hồ sơ bệnh nhân.");
      creating = !id;
      const station = await saveSourceStation("PATIENT_INTERVIEW", id, {...common, patient_profile_id: profileId, instruction, opening_message: opening});
      id = sourceId(station); form.setId(id); creating = false; form.setStatus(station.status);
      form.setNotice("Đã lưu hồ sơ và trạm. Đang lưu tiêu chí chấm…");
      for (const rubricId of deleted) {
        try {await studioRequest(`rubrics/${rubricId}`, "DELETE");} catch (error) {if (!(error instanceof StudioError) || error.status !== 404) throw error;}
        setDeleted(rows => rows.filter(value => value !== rubricId));
      }
      for (const rubric of rubrics) {
        const rubricId = acknowledged.current.get(rubric.localKey) || rubric._id;
        creating = !rubricId;
        const result = await studioRequest<{_id?: string; id?: string}>(`rubrics${rubricId ? `/${rubricId}` : ""}`, rubricId ? "PUT" : "POST", {
          station_id: id, title: rubric.title, description: rubric.description, display_order: rubric.display_order, levels: rubric.levels,
        });
        const savedId = sourceId(result); acknowledged.current.set(rubric.localKey, savedId); creating = false;
        setRubrics(rows => rows.map(row => row.localKey === rubric.localKey ? {...row, _id: savedId} : row));
      }
      const refreshed = await studioRequest<{max_score: number}>(`interview-stations/${id}`);
      form.setNotice(`Đã lưu đủ hồ sơ, trạm và tiêu chí. Tổng điểm: ${refreshed.max_score}.`); form.setDirty(false);
      if (activate) {await setSourceStatus({station_id: id, station_type: "PATIENT_INTERVIEW"}, true); form.setStatus("ACTIVE"); form.setNotice(`Đã kích hoạt trạm. Tổng điểm: ${refreshed.max_score}.`);}
      props.onSaved();
    } catch (error) {form.setError(error); if (creating && error instanceof StudioError && error.uncertain) form.setUncertain(true);}
    finally {form.setSaving(false);}
  }
  function patchRubric(key: string, patch: Partial<RubricDraft>) {setRubrics(rows => rows.map(row => row.localKey === key ? {...row, ...patch} : row)); form.setDirty(true);}
  if (form.loading || (form.detail && dependenciesLoading)) return <p>Đang tải trạm, hồ sơ và tiêu chí chấm…</p>;
  if (dependencyError || (props.stationId && !form.detail)) return <div className="space-y-3"><Problem error={dependencyError || form.error} /><Button onClick={() => {setDependencyError(null); setDependenciesLoading(true); setRetry(v => v + 1); if (!form.detail) form.retryLoad();}}>Tải lại nội dung</Button><Button variant="outline" onClick={props.onCancel}>Quay lại kho</Button></div>;
  const maximum = rubrics.reduce((sum, row) => sum + Math.max(0, ...row.levels.map(level => level.max_score)), 0);
  return <form className={authoringClass} onSubmit={e => e.preventDefault()} onChangeCapture={() => form.setDirty(true)}>
    {confirmationDialog}
    <h2 className="text-lg font-semibold text-slate-900">{props.readOnly ? "Nội dung trạm phỏng vấn" : "Soạn trạm phỏng vấn bệnh nhân"}</h2>
    <StationActions form={form} props={props} save={save} maximum={maximum} />
    <fieldset disabled={props.readOnly || form.saving || form.uploading} className="min-w-0 space-y-5">
      <details open className={sectionClass}><summary className="font-semibold cursor-pointer text-[#0A3268]">1. Thông tin trạm</summary><StationHeader form={form} props={props} />
        <div className="grid items-start gap-4 lg:grid-cols-2">
        <Field label="Hướng dẫn thí sinh"><textarea className={fieldClass} value={instruction} onChange={e => setInstruction(e.target.value)} /></Field>
        <Field label="Lời mở đầu bệnh nhân"><textarea className={fieldClass} value={opening} onChange={e => setOpening(e.target.value)} /></Field></div>
      </details>
      <details open className={sectionClass}><summary className="font-semibold cursor-pointer text-[#0A3268]">2. Hồ sơ bệnh nhân</summary>
        {!props.readOnly && <div className="flex flex-wrap gap-2 rounded-[3px] bg-slate-50 p-3"><Button type="button" variant="outline" onClick={() => setShowProfiles(value => !value)}>Chọn bệnh nhân đã có</Button>
          <Button type="button" variant="outline" onClick={async () => {if (patientTouched && !(await confirm({"title": "Tạo hồ sơ bệnh nhân mới", "description": "Bỏ thay đổi hồ sơ đang nhập để tạo hồ sơ mới?", "confirmLabel": "Tạo hồ sơ mới", "destructive": true}))) return; setPatient({...EMPTY_PATIENT}); setPatientId(undefined); setEditPatient(true); setPatientTouched(true); form.setDirty(true);}}>Tạo hồ sơ mới</Button>
          {patientId && !editPatient && <Button type="button" variant="outline" onClick={async () => {if ((await confirm({"title": "Sửa hồ sơ dùng chung", "description": "Hồ sơ này có thể được nhiều trạm sử dụng. Sửa sẽ ảnh hưởng các lượt tương lai của những trạm đó. Tiếp tục?", "confirmLabel": "Chỉnh sửa hồ sơ", "destructive": false}))) setEditPatient(true);}}>Chỉnh sửa hồ sơ đã chọn</Button>}
        </div>}
        {showProfiles && <div className="space-y-2 border p-3"><input aria-label="Tìm bệnh nhân" className={fieldClass} placeholder="Tìm bệnh nhân" value={search} onChange={e => {setSearch(e.target.value); setPage(1);}} />
          {profiles.map(row => <button type="button" key={sourceId(row)} className="block w-full border p-2 text-left text-sm" onClick={async () => {
            if (patientTouched && !(await confirm({"title": "Đổi hồ sơ bệnh nhân", "description": "Bỏ thay đổi hồ sơ chưa lưu và dùng hồ sơ đã chọn?", "confirmLabel": "Dùng hồ sơ đã chọn", "destructive": true}))) return; applyProfile(row); setShowProfiles(false); form.setDirty(true);
          }}>{row.name} · {row.age} tuổi</button>)}
          <div className="flex gap-3 text-sm"><button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Trước</button><span>Trang {page} · {profileTotal} hồ sơ</span><button type="button" disabled={page * 20 >= profileTotal} onClick={() => setPage(value => value + 1)}>Sau</button></div>
        </div>}
        <fieldset disabled={!editPatient} className="min-w-0 space-y-4">
          <p className="text-sm font-medium">Thông tin hiển thị cho thí sinh</p><div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <Field label="Tên bệnh nhân"><input className={fieldClass} value={patient.name} onChange={e => patchPatient({name: e.target.value})} /></Field>
            <Field label="Tuổi"><input className={fieldClass} type="number" min="0" max="130" value={patient.age} onChange={e => patchPatient({age: Number(e.target.value)})} /></Field>
            <Field label="Giới tính"><select className={fieldClass} value={patient.gender} onChange={e => patchPatient({gender: e.target.value as PatientDraft["gender"]})}><option value="MALE">Nam</option><option value="FEMALE">Nữ</option><option value="OTHER">Khác</option></select></Field>
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]"><div className="space-y-4"><Field label="Nhóm bệnh nhân"><input className={fieldClass} value={patient.patient_group} onChange={e => patchPatient({patient_group: e.target.value})} /></Field>
          <Field label="Mô tả được hiển thị"><textarea className={fieldClass} value={patient.description} onChange={e => patchPatient({description: e.target.value})} /></Field></div>
          <MediaField label="Ảnh bệnh nhân (tùy chọn)" mediaType="IMAGE" category="patient_avatar" allowExisting={false} value={patient.avt_id} onBusyChange={form.setUploading} onChange={id => patchPatient({avt_id: id})} /></div>
          <div className="space-y-4 border-t border-slate-200 pt-4"><p className="text-sm font-medium text-amber-800">Bệnh án riêng dùng cho mô phỏng và chấm — không hiện nguyên văn cho thí sinh</p>
          <div className="space-y-4">{PRIVATE_FIELDS.map(([key, label]) => <Field key={key} label={label}><textarea className={fieldClass} value={String(patient[key] ?? "")} onChange={e => patchPatient({[key]: e.target.value})} /></Field>)}</div></div>
        </fieldset>
      </details>
      <details open className={sectionClass}><summary className="font-semibold cursor-pointer text-[#0A3268]">3. Tiêu chí chấm</summary>
        {rubrics.map((rubric, index) => <div key={rubric.localKey} className="min-w-0 space-y-4 rounded-[3px] border border-slate-200 p-4">
          <p className="border-b border-slate-100 pb-3 text-sm font-semibold">Tiêu chí {index + 1} · tối đa {Math.max(0, ...rubric.levels.map(level => level.max_score))} điểm</p>
          <Field label="Tên tiêu chí"><input className={fieldClass} value={rubric.title} onChange={e => patchRubric(rubric.localKey, {title: e.target.value})} /></Field>
          <Field label="Mô tả tiêu chí"><textarea className={fieldClass} value={rubric.description} onChange={e => patchRubric(rubric.localKey, {description: e.target.value})} /></Field>
          {rubric.levels.map((level, i) => <div key={i} className="grid grid-cols-2 items-start gap-3 rounded-[3px] bg-slate-50 p-3 lg:grid-cols-[100px_100px_minmax(0,1fr)_auto]">
            <Field label="Điểm từ"><input className={fieldClass} type="number" min="0" step="any" value={level.min_score} onChange={e => patchRubric(rubric.localKey, {levels: rubric.levels.map((row, j) => j === i ? {...row, min_score: Number(e.target.value)} : row)})} /></Field>
            <Field label="Điểm đến"><input className={fieldClass} type="number" min="0" step="any" value={level.max_score} onChange={e => patchRubric(rubric.localKey, {levels: rubric.levels.map((row, j) => j === i ? {...row, max_score: Number(e.target.value)} : row)})} /></Field>
            <div className="col-span-2 lg:col-span-1"><Field label="Mô tả mức điểm"><textarea className={fieldClass} value={level.description} onChange={e => patchRubric(rubric.localKey, {levels: rubric.levels.map((row, j) => j === i ? {...row, description: e.target.value} : row)})} /></Field></div>
            <Button type="button" variant="ghost" className="justify-self-start text-red-700 hover:bg-red-50 lg:mt-7" onClick={() => patchRubric(rubric.localKey, {levels: rubric.levels.filter((_, j) => j !== i)})}>Xóa mức</Button>
          </div>)}
          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3"><Button type="button" variant="outline" onClick={() => patchRubric(rubric.localKey, {levels: [...rubric.levels, {min_score: 0, max_score: 1, description: ""}]})}>Thêm mức điểm</Button>
            <Button type="button" variant="outline" onClick={() => {const id = acknowledged.current.get(rubric.localKey) || rubric._id; if (id) setDeleted(rows => [...rows, id]); setRubrics(rows => rows.filter(row => row.localKey !== rubric.localKey)); form.setDirty(true);}}>Xóa tiêu chí</Button></div>
        </div>)}
        {!props.readOnly && <Button type="button" variant="outline" onClick={() => {setRubrics(rows => [...rows, {localKey: newObjectId(), title: "", description: "", display_order: Math.max(-1, ...rows.map(row => row.display_order)) + 1, levels: [{min_score: 0, max_score: 1, description: ""}]}]); form.setDirty(true);}}>Thêm tiêu chí</Button>}
      </details>
    </fieldset>
  </form>;
}
