"use client";

import { CaseDetailSection } from "./CaseDetailSection";
import { useState } from "react";
import { MedicalInvestigation, MedicalRecordItem, MedicalRecordPayload } from "../types/admin.types";
import { notifyAdminError, notifyAdminSuccess, formatAdminError } from "../utils/admin-error";
import { createMedicalRecord, updateMedicalRecord, uploadMedicalImage } from "../services/admin.api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

function Field({ label, value, onChange, required = false, multiline = false, type = "text", min, max, disabled = false, placeholder }: {
  label: string; value: string | number; onChange: (value: string) => void; required?: boolean; multiline?: boolean; type?: string; min?: number; max?: number; disabled?: boolean; placeholder?: string;
}) {
  return <label className="block space-y-1.5"><span className="text-xs font-bold text-slate-700">{label}</span>
    {multiline ? <Textarea placeholder={placeholder} required={required} value={value} onChange={(e) => onChange(e.target.value)} className="rounded-none bg-white border-slate-200 text-sm" /> :
      <Input placeholder={placeholder} required={required} disabled={disabled} type={type} min={min} max={max} step={type === "number" || type === "datetime-local" ? "any" : undefined} value={value} onChange={(e) => onChange(e.target.value)} className="rounded-none bg-white border-slate-200 text-sm" />}
  </label>;
}

function Investigations({ items, onChange, onUpload }: { items: MedicalInvestigation[]; onChange: (items: MedicalInvestigation[]) => void; onUpload: (file: File) => Promise<string> }) {
  return <div className="space-y-3">
    {items.map((item, index) => <CaseDetailSection key={index} title={item.name || `C\u1eadn l\u00e2m s\u00e0ng #${index + 1}`} className="border border-slate-200 p-3 space-y-3">
      <div className="flex justify-between"><span className="text-xs font-bold">Cận lâm sàng #{index + 1}</span><Button type="button" variant="ghost" onClick={() => onChange(items.filter((_, i) => i !== index))}>Xóa</Button></div>
      <div className="grid sm:grid-cols-2 gap-3">
        {([['name', 'Tên xét nghiệm'], ['action_code', 'Mã thao tác'], ['result', 'Kết quả'], ['interpretation', 'Diễn giải']] as const).map(([key, label]) => <Field key={key} label={label} value={item[key] || ""} required={key === "name" || key === "result"} multiline={key === "result" || key === "interpretation"} onChange={(value) => onChange(items.map((row, i) => i === index ? { ...row, [key]: value || null } : row))} />)}
        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-slate-700">Hình ảnh (JPEG, PNG, WebP, GIF · tối đa 10 MB)</span>
          <Input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="rounded-none border-slate-200 bg-white text-sm" onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            try {
              const image_url = await onUpload(file);
              onChange(items.map((row, i) => i === index ? { ...row, image_url } : row));
            } catch (error) { notifyAdminError(error, "Không tải được hình ảnh"); }
          }} />
          {item.image_url && <span className="block break-all text-xs text-slate-500">Ảnh đã lưu: {item.image_url}</span>}
        </label>
      </div>
      <Field label="Thuộc tính bổ sung (mỗi dòng tên=giá trị)" multiline value={Object.entries(item.qualifiers).map(([key, value]) => `${key}=${value}`).join('\n')} onChange={(value) => onChange(items.map((row, i) => i === index ? { ...row, qualifiers: Object.fromEntries(value.split('\n').map((line) => { const pos = line.indexOf('='); return pos < 0 ? [line, ''] : [line.slice(0, pos), line.slice(pos + 1)]; })) } : row))} />
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={item.available_on_request} onChange={(e) => onChange(items.map((row, i) => i === index ? { ...row, available_on_request: e.target.checked } : row))} />Chỉ cung cấp khi được yêu cầu</label>
    </CaseDetailSection>)}
    <Button type="button" variant="outline" className="rounded-none" onClick={() => onChange([...items, { name: "", result: "", qualifiers: {}, available_on_request: true }])}>+ Thêm cận lâm sàng</Button>
  </div>;
}

export function MedicalRecordForm({ item, readOnly = false, onSaved, onClose }: { item?: MedicalRecordItem; readOnly?: boolean; onSaved: () => void; onClose: () => void }) {
  const localTime = (value: string) => {
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, -1);
  };
  const [form, setForm] = useState<MedicalRecordPayload>(() => item ? {
    ...item,
    patient_info: { ...item.patient_info, time_admission: item.patient_info.time_admission ? localTime(item.patient_info.time_admission) : null },
    clinical_course: item.clinical_course.map((row) => ({ ...row, timestamp: localTime(row.timestamp) })),
  } : {
    code: `CASE-${Date.now().toString(36).toUpperCase().slice(-5)}-V1`, version: 1, title: "", specialty: "", is_active: true,
    patient_info: { display_name: "", age: 0, sex: "", occupation: "", general_description: "", time_admission: null },
    hpi: { chief_complaint: "", present_illness: "", concerns: [], expectations: [] },
    clinical_examination: { subjective_symptoms: [], constitutional_symptoms: [], objective_finding: { vital_signs: { measurements: [] }, physical_examination: [], investigations: [] } },
    diagnosis: [], prognosis: "", clinical_course: [], case_summary: { summary_text: "", syndromes: [] },
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const uploadImage = async (file: File) => {
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type) || !file.size || file.size > 10 * 1024 * 1024) {
      throw new Error("Chọn ảnh JPEG, PNG, WebP hoặc GIF, tối đa 10 MB.");
    }
    setUploading(true);
    try { return (await uploadMedicalImage(file)).image_url; }
    finally { setUploading(false); }
  };
  const [error, setError] = useState("");
  const objective = form.clinical_examination.objective_finding;
  const setObjective = (value: typeof objective) => setForm({ ...form, clinical_examination: { ...form.clinical_examination, objective_finding: value } });
  const lines = (value: string[]) => value.map((line) => line.trim()).filter(Boolean);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || uploading) return;
    if (!Number.isInteger(form.version) || form.version < 1) { setError("Phiên bản phải là số nguyên dương."); return; }
    if (![form.code, form.title, form.specialty, form.patient_info.display_name, form.patient_info.sex, form.hpi.chief_complaint, form.hpi.present_illness].every((value) => value.trim())) {
      setError("Vui lòng nhập đầy đủ mã, phiên bản, tiêu đề, chuyên ngành, thông tin bệnh nhân và bệnh sử."); return;
    }
    if (form.is_active && !form.case_summary?.summary_text.trim()) { setError("Bệnh án đang hoạt động cần có tóm tắt ca bệnh."); return; }
    if (!Number.isInteger(form.patient_info.age) || form.patient_info.age < 0 || form.patient_info.age > 130) { setError("Tuổi bệnh nhân phải là số nguyên từ 0 đến 130."); return; }
    setSaving(true); setError("");
    try {
      const content = {
        title: form.title.trim(), specialty: form.specialty.trim(), is_active: form.is_active,
        patient_info: { ...form.patient_info, time_admission: form.patient_info.time_admission ? new Date(form.patient_info.time_admission).toISOString() : null },
        hpi: { ...form.hpi, concerns: lines(form.hpi.concerns), expectations: lines(form.hpi.expectations) },
        clinical_examination: {
          ...form.clinical_examination,
          subjective_symptoms: lines(form.clinical_examination.subjective_symptoms), constitutional_symptoms: lines(form.clinical_examination.constitutional_symptoms),
          objective_finding: { ...objective, physical_examination: objective.physical_examination.map((row) => ({ ...row, action_code: row.action_code || null })), investigations: objective.investigations.map((row) => ({ ...row, action_code: row.action_code || null })) },
        },
        diagnosis: lines(form.diagnosis), prognosis: form.prognosis,
        clinical_course: form.clinical_course.map((row) => ({ ...row, timestamp: new Date(row.timestamp).toISOString(), investigations: row.investigations.map((test) => ({ ...test, action_code: test.action_code || null })) })),
        case_summary: form.case_summary ? { ...form.case_summary, syndromes: form.case_summary.syndromes.map((row) => ({ ...row, symptoms: lines(row.symptoms) })) } : null,
      };
      if (item) await updateMedicalRecord(item.id, content);
      else await createMedicalRecord({ ...content, code: form.code.trim(), version: form.version });
      notifyAdminSuccess(item ? "Cập nhật bệnh án thành công" : "Tạo bệnh án mới thành công");
      onSaved();
    } catch (err) {
      const formatted = formatAdminError(err, "Không lưu được bệnh án");
      setError(`${formatted.title}: ${formatted.description}`);
      notifyAdminError(err, "Không lưu được bệnh án");
    }
    finally { setSaving(false); }
  };

  return <form onSubmit={handleSave} className="space-y-5">
    {uploading && <p role="status" className="text-sm text-slate-600">Đang tải hình ảnh...</p>}
    <fieldset disabled={readOnly || saving || uploading} className="space-y-5">
      {item && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-4 text-xs">
            <span>Mã: <strong className="font-mono text-slate-900 text-sm">{form.code}</strong></span>
            <span className="text-slate-300">•</span>
            <span>Phiên bản: <strong className="font-mono text-slate-900 text-sm">v{form.version}</strong></span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Trạng thái:</span>
            <div className="inline-flex border border-slate-300 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setForm({ ...form, is_active: true })}
                className={`px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                  form.is_active
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Hoạt động
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, is_active: false })}
                className={`px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                  !form.is_active
                    ? "bg-rose-600 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Tạm dừng
              </button>
            </div>
          </div>
        </div>
      )}

      {!item && <Field label="Phiên bản" type="number" min={1} required value={form.version} onChange={value => setForm({ ...form, version: Number(value) })} />}
      {!item && (
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <span className="text-xs font-semibold text-slate-600">Trạng thái phát hành ca bệnh:</span>
          <div className="inline-flex border border-slate-300 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setForm({ ...form, is_active: true })}
              className={`px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                form.is_active
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Hoạt động
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, is_active: false })}
              className={`px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                !form.is_active
                  ? "bg-rose-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Tạm dừng
            </button>
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Tiêu đề ca bệnh" required placeholder="Nhập tiêu đề ca bệnh..." value={form.title} onChange={(title) => setForm({ ...form, title })} />
        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-slate-700">Chuyên ngành</span>
          <select required value={form.specialty} onChange={(event) => setForm({ ...form, specialty: event.target.value })} className="h-10 w-full rounded-none border border-slate-200 bg-white px-3 text-sm">
            <option value="" disabled>Chọn chuyên ngành</option>
            {["Hô hấp", "Tim mạch", "Chấn thương chỉnh hình"].map((specialty) => <option key={specialty} value={specialty}>{specialty}</option>)}
          </select>
        </label>
      </div>
      <CaseDetailSection title="Thông tin bệnh nhân" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Tên hiển thị" required value={form.patient_info.display_name} onChange={(display_name) => setForm({ ...form, patient_info: { ...form.patient_info, display_name } })} />
          <Field label="Tuổi" type="number" min={0} max={130} required value={form.patient_info.age} onChange={(value) => setForm({ ...form, patient_info: { ...form.patient_info, age: Number(value) } })} />
          {([['sex', 'Giới tính'], ['occupation', 'Nghề nghiệp'], ['general_description', 'Mô tả chung']] as const).map(([key, label]) => <Field key={key} label={label} required={key === 'sex'} multiline={key === 'general_description'} value={form.patient_info[key] || ''} onChange={(value) => setForm({ ...form, patient_info: { ...form.patient_info, [key]: value } })} />)}
          <Field label="Thời gian nhập viện" type="datetime-local" value={form.patient_info.time_admission || ''} onChange={(time_admission) => setForm({ ...form, patient_info: { ...form.patient_info, time_admission: time_admission || null } })} />
        </div>
      </CaseDetailSection>
      <CaseDetailSection title="Bệnh sử và tiền sử" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        {([['chief_complaint', 'Lý do đến khám'], ['present_illness', 'Bệnh sử hiện tại'], ['past_medical_history', 'Tiền sử bệnh'], ['medication_history', 'Thuốc đang dùng'], ['allergy_history', 'Tiền sử dị ứng'], ['family_history', 'Tiền sử gia đình'], ['social_history', 'Tiền sử xã hội']] as const).map(([key, label]) => <Field key={key} label={label} multiline required={key === 'chief_complaint' || key === 'present_illness'} value={form.hpi[key] || ''} onChange={(value) => setForm({ ...form, hpi: { ...form.hpi, [key]: value } })} />)}
        {([['concerns', 'Mối lo của bệnh nhân'], ['expectations', 'Mong đợi của bệnh nhân']] as const).map(([key, label]) => <Field key={key} label={`${label} (mỗi dòng một mục)`} multiline value={form.hpi[key].join('\n')} onChange={(value) => setForm({ ...form, hpi: { ...form.hpi, [key]: value.split('\n') } })} />)}
      </CaseDetailSection>
      <CaseDetailSection title="Khám lâm sàng" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        {([['subjective_symptoms', 'Triệu chứng cơ năng'], ['constitutional_symptoms', 'Triệu chứng toàn thân']] as const).map(([key, label]) => <Field key={key} label={`${label} (mỗi dòng một mục)`} multiline value={form.clinical_examination[key].join('\n')} onChange={(value) => setForm({ ...form, clinical_examination: { ...form.clinical_examination, [key]: value.split('\n') } })} />)}
        <h4 className="text-xs font-bold">Dấu hiệu sinh tồn</h4>
        {(objective.vital_signs?.measurements || []).map((row, index, items) => <CaseDetailSection key={index} title={row.name || `D\u1ea5u hi\u1ec7u #${index + 1}`} className="border border-slate-200 p-3 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">{([['action_code', 'Mã thao tác'], ['name', 'Tên dấu hiệu'], ['value', 'Giá trị'], ['unit', 'Đơn vị'], ['context', 'Bối cảnh']] as const).map(([key, label]) => <Field key={key} label={label} required={key === 'action_code' || key === 'name' || key === 'value'} value={row[key] ?? ''} onChange={(value) => setObjective({ ...objective, vital_signs: { measurements: items.map((item, i) => i === index ? { ...item, [key]: value } : item) } })} />)}</div>
          <Field label="Thuộc tính bổ sung (mỗi dòng tên=giá trị)" multiline value={Object.entries(row.qualifiers).map(([key, value]) => `${key}=${value}`).join('\n')} onChange={(value) => setObjective({ ...objective, vital_signs: { measurements: items.map((item, i) => i === index ? { ...item, qualifiers: Object.fromEntries(value.split('\n').map((line) => { const pos = line.indexOf('='); return pos < 0 ? [line, ''] : [line.slice(0, pos), line.slice(pos + 1)]; })) } : item) } })} />
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={row.critical} onChange={(e) => setObjective({ ...objective, vital_signs: { measurements: items.map((item, i) => i === index ? { ...item, critical: e.target.checked } : item) } })} />Dấu hiệu nguy hiểm</label>
          <Button type="button" variant="outline" onClick={() => setObjective({ ...objective, vital_signs: { measurements: items.filter((_, i) => i !== index) } })}>Xóa dấu hiệu</Button>
        </CaseDetailSection>)}
        <Button type="button" variant="outline" className="rounded-none" onClick={() => setObjective({ ...objective, vital_signs: { measurements: [...(objective.vital_signs?.measurements || []), { action_code: '', name: '', value: '', qualifiers: {}, critical: false }] } })}>+ Thêm dấu hiệu sinh tồn</Button>
        <h4 className="text-xs font-bold">Khám thực thể</h4>
        {objective.physical_examination.map((row, index, items) => <CaseDetailSection key={index} title={row.examination || row.system || `M\u1ee5c kh\u00e1m #${index + 1}`} className="border border-slate-200 p-3 space-y-3">
          {([['action_code', 'Mã thao tác'], ['system', 'Hệ cơ quan'], ['examination', 'Thao tác khám'], ['finding', 'Kết quả khám']] as const).map(([key, label]) => <Field key={key} label={label} required={key !== 'action_code'} value={row[key] || ''} onChange={(value) => setObjective({ ...objective, physical_examination: items.map((item, i) => i === index ? { ...item, [key]: value } : item) })} />)}
          <Field label="Thuộc tính bổ sung (mỗi dòng tên=giá trị)" multiline value={Object.entries(row.qualifiers).map(([key, value]) => `${key}=${value}`).join('\n')} onChange={(value) => setObjective({ ...objective, physical_examination: items.map((item, i) => i === index ? { ...item, qualifiers: Object.fromEntries(value.split('\n').map((line) => { const pos = line.indexOf('='); return pos < 0 ? [line, ''] : [line.slice(0, pos), line.slice(pos + 1)]; })) } : item) })} />
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={row.critical} onChange={(e) => setObjective({ ...objective, physical_examination: items.map((item, i) => i === index ? { ...item, critical: e.target.checked } : item) })} />Phát hiện quan trọng</label>
          <Button type="button" variant="outline" onClick={() => setObjective({ ...objective, physical_examination: items.filter((_, i) => i !== index) })}>Xóa mục khám</Button>
        </CaseDetailSection>)}
        <Button type="button" variant="outline" className="rounded-none" onClick={() => setObjective({ ...objective, physical_examination: [...objective.physical_examination, { system: '', examination: '', finding: '', qualifiers: {}, critical: false }] })}>+ Thêm mục khám</Button>
        <h4 className="text-xs font-bold">Cận lâm sàng</h4>
        <Investigations onUpload={uploadImage} items={objective.investigations} onChange={(investigations) => setObjective({ ...objective, investigations })} />
      </CaseDetailSection>
      <Field label="Chẩn đoán (mỗi dòng một mục)" multiline value={form.diagnosis.join('\n')} onChange={(value) => setForm({ ...form, diagnosis: value.split('\n') })} />
      <Field label="Tiên lượng" multiline value={form.prognosis || ''} onChange={(prognosis) => setForm({ ...form, prognosis })} />
      <CaseDetailSection title="Diễn biến lâm sàng" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        {form.clinical_course.map((row, index, items) => <CaseDetailSection key={index} title={row.timestamp ? row.timestamp.replace("T", " ") : `Di\u1ec5n bi\u1ebfn #${index + 1}`} className="border border-slate-200 p-3 space-y-3">
          <Field label="Thời điểm" type="datetime-local" required value={row.timestamp} onChange={(timestamp) => setForm({ ...form, clinical_course: items.map((item, i) => i === index ? { ...item, timestamp } : item) })} />
          {([['clinical_finding', 'Tình trạng lâm sàng'], ['treatment', 'Điều trị'], ['outcome', 'Kết quả']] as const).map(([key, label]) => <Field key={key} label={label} multiline required={key === 'clinical_finding'} value={row[key] || ''} onChange={(value) => setForm({ ...form, clinical_course: items.map((item, i) => i === index ? { ...item, [key]: value } : item) })} />)}
          <Investigations onUpload={uploadImage} items={row.investigations} onChange={(investigations) => setForm({ ...form, clinical_course: items.map((item, i) => i === index ? { ...item, investigations } : item) })} />
          <Button type="button" variant="outline" onClick={() => setForm({ ...form, clinical_course: items.filter((_, i) => i !== index) })}>Xóa diễn biến</Button>
        </CaseDetailSection>)}
        <Button type="button" variant="outline" className="rounded-none" onClick={() => setForm({ ...form, clinical_course: [...form.clinical_course, { timestamp: '', clinical_finding: '', investigations: [], treatment: '', outcome: '' }] })}>+ Thêm diễn biến</Button>
      </CaseDetailSection>
      <CaseDetailSection title="Tóm tắt ca bệnh" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        <Field label="Nội dung tóm tắt" multiline required={form.is_active} value={form.case_summary?.summary_text || ''} onChange={(summary_text) => setForm({ ...form, case_summary: { summary_text, syndromes: form.case_summary?.syndromes || [] } })} />
        {(form.case_summary?.syndromes || []).map((row, index, items) => <CaseDetailSection key={index} title={row.name || `H\u1ed9i ch\u1ee9ng #${index + 1}`} className="border border-slate-200 p-3 space-y-3">
          <Field label="Tên hội chứng" required value={row.name} onChange={(name) => setForm({ ...form, case_summary: { summary_text: form.case_summary?.summary_text || '', syndromes: items.map((item, i) => i === index ? { ...item, name } : item) } })} />
          <Field label="Triệu chứng (mỗi dòng một mục)" multiline value={row.symptoms.join('\n')} onChange={(value) => setForm({ ...form, case_summary: { summary_text: form.case_summary?.summary_text || '', syndromes: items.map((item, i) => i === index ? { ...item, symptoms: value.split('\n') } : item) } })} />
          <Button type="button" variant="outline" onClick={() => setForm({ ...form, case_summary: { summary_text: form.case_summary?.summary_text || '', syndromes: items.filter((_, i) => i !== index) } })}>Xóa hội chứng</Button>
        </CaseDetailSection>)}
        <Button type="button" variant="outline" className="rounded-none" onClick={() => setForm({ ...form, case_summary: { summary_text: form.case_summary?.summary_text || '', syndromes: [...(form.case_summary?.syndromes || []), { name: '', symptoms: [] }] } })}>+ Thêm hội chứng</Button>
      </CaseDetailSection>
    </fieldset>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><Button type="button" variant="outline" disabled={saving || uploading} onClick={onClose} className="rounded-none">{readOnly ? 'Đóng' : 'Hủy bỏ'}</Button>{!readOnly && <Button type="submit" disabled={saving || uploading} className="rounded-none bg-[#0A3268] text-white">{saving ? 'Đang lưu...' : item ? 'Lưu thay đổi' : 'Thêm ca bệnh'}</Button>}</div>
  </form>;
}
