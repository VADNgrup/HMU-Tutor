"use client";

import type { TopicOption, TopicSpecialtyOption } from "./CaseTopicSelector";
import { TopicCompetencySelector } from "./TopicCompetencySelector";
import { topicCompetencyOptions, topicCompetencyPayload } from "../utils/topic-competency";
import { CBDConfigForm, IRTFields } from "./CBDConfigForm";
import { CaseDetailSection } from "./CaseDetailSection";
import { useEffect, useState } from "react";
import { CaseMiniCEXConfigItem, CaseCBDConfigItem, CaseConfigPayload, CaseObservation, MedicalRecordSummary, TrainingTreeNode } from "../types/admin.types";
import { notifyAdminError, notifyAdminSuccess, formatAdminError } from "../utils/admin-error";
import { fetchAdminKnowledgeTopics, fetchAdminSpecialties, fetchMedicalRecords, fetchCompetencyFrameworks, fetchTrainingTree, createCaseMiniCexConfig, updateCaseMiniCexConfig } from "../services/admin.api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function Field({ label, value, onChange, required = false, multiline = false, type = "text", min, max, step, disabled = false, placeholder }: {
  label: string; value: string | number; onChange: (value: string) => void; required?: boolean; multiline?: boolean; type?: string; min?: number; max?: number; step?: string; disabled?: boolean; placeholder?: string;
}) {
  return <label className="block space-y-1.5"><span className="text-xs font-bold text-slate-700">{label}</span>
    {multiline ? <Textarea placeholder={placeholder} required={required} value={value} onChange={(e) => onChange(e.target.value)} className="rounded-none border-slate-200 bg-white text-sm" /> : <Input placeholder={placeholder} required={required} disabled={disabled} type={type} min={min} max={max} step={step} value={value} onChange={(e) => onChange(e.target.value)} className="rounded-none border-slate-200 bg-white text-sm" />}
  </label>;
}

export function CaseConfigForm(props: {
  kind: "minicex" | "cbd"; item?: CaseMiniCEXConfigItem | CaseCBDConfigItem; readOnly?: boolean; onSaved: () => void; onClose: () => void;
}) {
  return props.kind === "cbd" ? <CBDConfigForm {...props} item={props.item as CaseCBDConfigItem | undefined} />
    : <MiniCEXConfigForm {...props} item={props.item as CaseMiniCEXConfigItem | undefined} />;
}

function MiniCEXConfigForm({ item, readOnly = false, onSaved, onClose }: {
  item?: CaseMiniCEXConfigItem; readOnly?: boolean; onSaved: () => void; onClose: () => void;
}) {
  const mini = true;
  const miniItem = item;
  const [form, setForm] = useState<CaseConfigPayload>(() => ({
    code: item?.code || `${mini ? "MINICEX" : "CBD"}-${Date.now().toString(36).toUpperCase().slice(-5)}-V1`, version: item?.version || 1, title: item?.title || "",
    medical_record_id: item?.medical_record_id || "", medical_record_version: item?.medical_record_version || "",
    skills: item?.skills || {}, observations: item?.observations || [],
    difficulty_level: miniItem?.difficulty_level || "Medium",
    timing: miniItem?.timing || { clinical_encounter_seconds: 900, case_presentation_seconds: 420, self_assessment_seconds: 180 },
    actions: miniItem?.actions || [],
    grading_reference: miniItem?.grading_reference || { key_findings: [], differential_diagnoses: [], red_flags: [], management_principles: [] },
  }));
  const [records, setRecords] = useState<MedicalRecordSummary[]>([]);
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [specialties, setSpecialties] = useState<TopicSpecialtyOption[]>([]);
  const [trees, setTrees] = useState<TrainingTreeNode[]>([]);
  const [loading, setLoading] = useState(!readOnly);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [optionError, setOptionError] = useState("");
  const lines = (values: string[]) => values.map((value) => value.trim()).filter(Boolean);
  const pairOptions = topicCompetencyOptions(trees, topics);
  const skillOptions = trees.flatMap(t => (t.children || []).flatMap(d => (d.children || []).filter(c => c.competency_type === "SKILL")));
  const setObservation = (index: number, value: CaseObservation) => setForm({ ...form, observations: form.observations.map((row, i) => i === index ? value : row) });

  useEffect(() => {
    let cancelled = false;
    const loadOptions = async () => {
      try {
        const allRecords: MedicalRecordSummary[] = [];
        const frameworkIds: string[] = [];
        const allTopics: TopicOption[] = [];
        let allSpecialties: TopicSpecialtyOption[] = [];
        await Promise.all([
          (async () => { let offset = 0; while (true) { const res = await fetchAdminKnowledgeTopics(100, offset); allTopics.push(...res.items); offset += res.items.length; if (!res.items.length || offset >= res.total) break; } })(),
          (async () => { allSpecialties = await fetchAdminSpecialties(); })(),
          (async () => { let offset = 0; while (true) { const res = await fetchMedicalRecords(100, offset); allRecords.push(...res.items); offset += res.items.length; if (!res.items.length || offset >= res.total) break; } })(),
          (async () => { let offset = 0; while (true) { const res = await fetchCompetencyFrameworks(100, offset); frameworkIds.push(...res.items.map((fw) => fw.id)); offset += res.items.length; if (!res.items.length || offset >= res.total) break; } })(),
        ]);
        const frameworkTrees = await Promise.all(frameworkIds.map((id) => fetchTrainingTree(id)));
        if (!cancelled) { setRecords(allRecords); setTrees(frameworkTrees); setTopics(allTopics); setSpecialties(allSpecialties); }
      } catch (err) { if (!cancelled) setOptionError(err instanceof Error ? err.message : "Không tải được danh sách lựa chọn."); }
      finally { if (!cancelled) setLoading(false); }
    };
    loadOptions();
    return () => { cancelled = true; };
  }, []);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || loading) return;
    setError("");
    if (!form.code.trim() || !form.title.trim() || !form.medical_record_id) { setError("Vui lòng nhập mã, tiêu đề và chọn bệnh án."); return; }
    try {
      const payload: CaseConfigPayload = {
        ...form, code: form.code.trim(), title: form.title.trim(),
        ...(mini ? { actions: form.actions?.map((action) => ({ ...action, aliases: lines(action.aliases) })), grading_reference: form.grading_reference ? {
          key_findings: lines(form.grading_reference.key_findings), differential_diagnoses: lines(form.grading_reference.differential_diagnoses), red_flags: lines(form.grading_reference.red_flags), management_principles: lines(form.grading_reference.management_principles),
        } : undefined } : {}),
      };
      setSaving(true);
      if (item) {
        const { code: _code, version: _version, ...content } = payload;
        void _code;
        void _version;
        await updateCaseMiniCexConfig(item.id, content);
      } else await createCaseMiniCexConfig(payload);
      notifyAdminSuccess(item ? "Cập nhật cấu hình ca bệnh thành công" : "Tạo cấu hình ca bệnh mới thành công");
      onSaved();
    } catch (err) {
      const formatted = formatAdminError(err, "Không lưu được cấu hình");
      setError(`${formatted.title}: ${formatted.description}`);
      notifyAdminError(err, "Không lưu được cấu hình");
    }
    finally { setSaving(false); }
  };

  return <form onSubmit={handleSave} className="space-y-5">
    {optionError && <p role="alert" className="text-sm text-red-600">{optionError}</p>}
    {loading && <p className="text-sm text-slate-500">Đang tải dữ liệu lựa chọn...</p>}
    <fieldset disabled={readOnly || saving || loading || !!optionError} className="space-y-5">
      {item && (
        <div className="flex items-center justify-between border-b border-slate-200 pb-3 text-xs text-slate-500">
          <span>Mã tham chiếu: <strong className="font-mono text-slate-700">{form.code}</strong></span>
          <span>Phiên bản: <strong className="font-mono text-slate-700">v{form.version}</strong></span>
        </div>
      )}
      <Field label="Tiêu đề cấu hình ca bệnh" required placeholder="Nhập tiêu đề cấu hình ca bệnh..." value={form.title} onChange={(title) => setForm({ ...form, title })} />
      <div className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        <Label className="text-xs font-bold">Ca bệnh áp dụng</Label>
        {readOnly ? <p className="text-sm">{records.find((row) => row.id === form.medical_record_id)?.title || form.medical_record_id} (v{form.medical_record_version})</p> : <Select value={form.medical_record_id} onValueChange={(id) => { const record = records.find((row) => row.id === id); if (record) setForm({ ...form, medical_record_id: record.id, medical_record_version: record.version }); }}>
          <SelectTrigger className="w-full rounded-none bg-white"><SelectValue placeholder="Chọn bệnh án" /></SelectTrigger>
          <SelectContent>{records.filter((row) => row.is_active || row.id === form.medical_record_id).map((record) => <SelectItem key={record.id} value={record.id}>{record.code} — {record.title} (v{record.version})</SelectItem>)}</SelectContent>
        </Select>}
        <p className="text-xs text-slate-500">Phiên bản bệnh án: {form.medical_record_version || 'Chưa chọn'}</p>
      </div>
      {<div className="space-y-2"><Label className="text-xs font-bold">Độ khó</Label><Select value={form.difficulty_level} onValueChange={(value) => setForm({ ...form, difficulty_level: value || 'Medium' })}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Easy">Dễ</SelectItem><SelectItem value="Medium">Trung bình</SelectItem><SelectItem value="Hard">Khó</SelectItem></SelectContent></Select></div>}
      <CaseDetailSection title="Thời gian (giây)" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="grid sm:grid-cols-3 gap-3">{([['clinical_encounter_seconds', 'Khám lâm sàng'], ['case_presentation_seconds', 'Trình bày ca'], ['self_assessment_seconds', 'Tự đánh giá']] as const).map(([key, label]) => <Field key={key} label={label} type="number" required min={60} max={14400} value={form.timing[key] ?? ''} onChange={(value) => setForm({ ...form, timing: { ...form.timing, [key]: Number(value) } })} />)}</div>
      </CaseDetailSection>
      {mini && <>
        <CaseDetailSection title="Danh mục thao tác" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
          {(form.actions || []).map((action, index, items) => <CaseDetailSection key={index} title={action.name || action.action_code || `Thao t\u00e1c #${index + 1}`} className="border border-slate-200 p-3 space-y-3">
            {([['action_code', 'Mã thao tác'], ['name', 'Tên thao tác'], ['description', 'Mô tả'], ['applicability', 'Điều kiện áp dụng']] as const).map(([key, label]) => <Field key={key} label={label} required={key === 'action_code' || key === 'name'} multiline={key === 'description'} value={action[key] || ''} onChange={(value) => setForm({ ...form, actions: items.map((row, i) => i === index ? { ...row, [key]: value } : row) })} />)}
            <Label className="text-xs font-bold">Loại thao tác</Label><Select value={action.type} onValueChange={(value) => { if (value === 'PHYSICAL_EXAM' || value === 'VITAL_SIGN' || value === 'INVESTIGATION') setForm({ ...form, actions: items.map((row, i) => i === index ? { ...row, type: value } : row) }); }}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="PHYSICAL_EXAM">Khám thực thể</SelectItem><SelectItem value="VITAL_SIGN">Dấu hiệu sinh tồn</SelectItem><SelectItem value="INVESTIGATION">Cận lâm sàng</SelectItem></SelectContent></Select>
            <Field label="Tên gọi khác (mỗi dòng một tên)" multiline value={action.aliases.join('\n')} onChange={(value) => setForm({ ...form, actions: items.map((row, i) => i === index ? { ...row, aliases: value.split('\n') } : row) })} />
            <Field label="Thuộc tính bổ sung (mỗi dòng tên=giá trị 1,giá trị 2)" multiline value={Object.entries(action.qualifiers).map(([key, values]) => `${key}=${values.join(',')}`).join('\n')} onChange={(value) => setForm({ ...form, actions: items.map((row, i) => i === index ? { ...row, qualifiers: Object.fromEntries(value.split('\n').map((line) => { const pos = line.indexOf('='); return pos < 0 ? [line, []] : [line.slice(0, pos), line.slice(pos + 1).split(',')]; })) } : row) })} />
            <Button type="button" variant="outline" onClick={() => setForm({ ...form, actions: items.filter((_, i) => i !== index) })}>Xóa thao tác</Button>
          </CaseDetailSection>)}
          <Button type="button" variant="outline" className="rounded-none" onClick={() => setForm({ ...form, actions: [...(form.actions || []), { action_code: '', name: '', type: 'PHYSICAL_EXAM', description: '', applicability: null, aliases: [], qualifiers: {} }] })}>+ Thêm thao tác</Button>
        </CaseDetailSection>
        {form.grading_reference && <CaseDetailSection title="Thông tin tham chiếu chấm điểm" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
          {([['key_findings', 'Phát hiện chính'], ['differential_diagnoses', 'Chẩn đoán phân biệt'], ['red_flags', 'Dấu hiệu nguy hiểm'], ['management_principles', 'Nguyên tắc xử trí']] as const).map(([key, label]) => <Field key={key} label={`${label} (mỗi dòng một mục)`} multiline value={form.grading_reference![key].join('\n')} onChange={(value) => setForm({ ...form, grading_reference: { ...form.grading_reference!, [key]: value.split('\n') } })} />)}
        </CaseDetailSection>}
      </>}
      <CaseDetailSection title="SKILL" className="space-y-3">
        {skillOptions.map(skill => <label key={skill.code} className="flex gap-2 text-sm"><input type="checkbox" checked={skill.code in form.skills}
          onChange={e => { const selected = { ...form.skills }; if (e.target.checked) selected[skill.code] = null; else delete selected[skill.code]; setForm({ ...form, skills: selected }); }} />{skill.name}</label>)}
        {Object.keys(form.skills).map(code => <div key={code}><p className="text-sm">{skillOptions.find(s => s.code === code)?.name || code}</p>
          <IRTFields value={form.skills[code] ?? null} onChange={irt => setForm({ ...form, skills: { ...form.skills, [code]: irt } })} />
        </div>)}
      </CaseDetailSection>
      <CaseDetailSection title="Mục quan sát" className="space-y-3">
        {form.observations.map((observation, index) => <CaseDetailSection key={observation.code} title={observation.code} className="border border-slate-200 p-3 space-y-3">
          <Field label="Mô tả quan sát" required multiline value={observation.description} onChange={description => setObservation(index, { ...observation, description })} />
          <Field label="Trọng số" type="number" min={0.000001} step="any" required value={observation.weight} onChange={value => setObservation(index, { ...observation, weight: Number(value) })} />
          <label className="flex gap-2 text-xs"><input type="checkbox" checked={observation.required_in_presentation} onChange={e => setObservation(index, { ...observation, required_in_presentation: e.target.checked })} />Bắt buộc trong trình bày ca</label>
          <TopicCompetencySelector options={pairOptions} selected={observation.topic_competencies} specialties={specialties} readOnly={readOnly}
            onChange={pairs => setObservation(index, { ...observation, ...topicCompetencyPayload(pairs) })} />
          <IRTFields value={observation.irt} onChange={irt => setObservation(index, { ...observation, irt })} />
          <Button type="button" variant="outline" onClick={() => setForm({ ...form, observations: form.observations.filter((_, i) => i !== index) })}>Xóa mục quan sát</Button>
        </CaseDetailSection>)}
        <Button type="button" variant="outline" onClick={() => setForm({ ...form, observations: [...form.observations, { code: `OBS-${Date.now().toString(36)}`, description: "", weight: 1, required_in_presentation: false, topic_competencies: [], irt: null }] })}>Thêm mục quan sát</Button>
      </CaseDetailSection>
    </fieldset>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><Button type="button" variant="outline" disabled={saving} onClick={onClose} className="rounded-none">{readOnly ? 'Đóng' : 'Hủy bỏ'}</Button>{!readOnly && <Button type="submit" disabled={saving || loading || !!optionError} className="rounded-none bg-[#0A3268] text-white">{saving ? 'Đang lưu...' : item ? 'Lưu thay đổi' : 'Thêm cấu hình'}</Button>}</div>
  </form>;
}
