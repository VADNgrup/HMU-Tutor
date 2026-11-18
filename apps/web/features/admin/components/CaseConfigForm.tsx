"use client";

import { CaseTopicSelector, TopicOption, TopicSpecialtyOption } from "./CaseTopicSelector";
import { CaseDetailSection } from "./CaseDetailSection";
import { useEffect, useState } from "react";
import { CaseMiniCEXConfigItem, CaseCBDConfigItem, CaseConfigPayload, CaseCriterion, CasePerformanceLevel, CaseRubricItem, MedicalRecordSummary, QuestionCompetencyRef, TrainingTreeNode } from "../types/admin.types";
import { notifyAdminError, notifyAdminSuccess, formatAdminError } from "../utils/admin-error";
import { fetchAdminKnowledgeTopics, fetchAdminSpecialties, fetchMedicalRecords, fetchCaseRubrics, fetchCaseRubric, fetchCompetencyFrameworks, fetchTrainingTree, createCaseMiniCexConfig, createCaseCbdConfig, updateCaseMiniCexConfig, updateCaseCbdConfig } from "../services/admin.api";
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

function LevelFields({ levels, onChange }: { levels: CasePerformanceLevel[]; onChange: (levels: CasePerformanceLevel[]) => void }) {
  return <div className="space-y-2">{levels.map((level, index) => <CaseDetailSection key={index} title={`M\u1ee9c ${level.level}: ${level.label}`} className="border border-slate-200 p-3 space-y-2">
    <Field label="Mức đánh giá" type="number" min={1} required value={level.level} onChange={(value) => onChange(levels.map((row, i) => i === index ? { ...row, level: Number(value) } : row))} />
    <Field label="Nhãn mức" required value={level.label} onChange={(label) => onChange(levels.map((row, i) => i === index ? { ...row, label } : row))} />
    <Field label="Mô tả hành vi" multiline required value={level.descriptor} onChange={(descriptor) => onChange(levels.map((row, i) => i === index ? { ...row, descriptor } : row))} />
  </CaseDetailSection>)}</div>;
}

export function CaseConfigForm({ kind, item, readOnly = false, onSaved, onClose }: {
  kind: "minicex" | "cbd"; item?: CaseMiniCEXConfigItem | CaseCBDConfigItem; readOnly?: boolean; onSaved: () => void; onClose: () => void;
}) {
  const mini = kind === "minicex";
  const miniItem = item && "difficulty_level" in item ? item : undefined;
  const cbdItem = item && "mode" in item ? item : undefined;
  const [form, setForm] = useState<CaseConfigPayload>(() => ({
    code: item?.code || `${mini ? "MINICEX" : "CBD"}-${Date.now().toString(36).toUpperCase().slice(-5)}-V1`, version: item?.version || 1, title: item?.title || "",
    medical_record_id: item?.medical_record_id || "", medical_record_version: item?.medical_record_version || "",
    rubric_id: item?.rubric_id || "", rubric_version: item?.rubric_version || "", criterias: [],
    ...(mini ? {
      difficulty_level: miniItem?.difficulty_level || "Medium",
      timing: miniItem?.timing || { clinical_encounter_seconds: 900, case_presentation_seconds: 420, self_assessment_seconds: 180 },
      actions: miniItem?.actions || [],
      grading_reference: miniItem?.grading_reference || { key_findings: [], differential_diagnoses: [], red_flags: [], management_principles: [] },
    } : {
      mode: cbdItem?.mode || "basic", timing: cbdItem?.timing || { case_discussion_seconds: 900, self_assessment_seconds: 180 },
      advance_policy: cbdItem?.advance_policy || { min_questions_per_criterion: 2, max_questions_per_criterion: 3, max_total_questions: 10 },
    }),
  }));
  const [criteria, setCriteria] = useState<CaseCriterion[]>(item?.criterias || []);
  const [records, setRecords] = useState<MedicalRecordSummary[]>([]);
  const [rubrics, setRubrics] = useState<CaseRubricItem[]>([]);
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [specialties, setSpecialties] = useState<TopicSpecialtyOption[]>([]);
  const [trees, setTrees] = useState<TrainingTreeNode[]>([]);
  const [loading, setLoading] = useState(!readOnly);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [optionError, setOptionError] = useState("");
  const [irtLists, setIrtLists] = useState<Record<string, { tau: string; scores: string }>>(() => Object.fromEntries((item?.criterias || []).map((criterion) => [criterion.criterion_code, { tau: (criterion.irt?.tau || []).join(', '), scores: (criterion.irt?.score_values || []).join(', ') }])));
  const lines = (values: string[]) => values.map((value) => value.trim()).filter(Boolean);
  const sameRef = (a: QuestionCompetencyRef, b: QuestionCompetencyRef) => a.framework_id === b.framework_id && a.framework_version === b.framework_version && a.competency_code === b.competency_code;
  const competencyOptions = trees.flatMap((tree) => (tree.children || []).flatMap((domain) => (domain.children || []).map((node) => ({
    ref: { framework_id: tree.document_id, framework_version: tree.version || 1, competency_code: node.code }, name: `${tree.name} (v${tree.version}) / ${node.name}`,
  }))));
  const setCriterion = (index: number, value: CaseCriterion) => setCriteria((prev) => prev.map((row, i) => i === index ? value : row));

  useEffect(() => {
    let cancelled = false;
    const loadOptions = async () => {
      try {
        const allRecords: MedicalRecordSummary[] = [];
        const allRubrics: CaseRubricItem[] = [];
        const frameworkIds: string[] = [];
        const allTopics: TopicOption[] = [];
        let allSpecialties: TopicSpecialtyOption[] = [];
        await Promise.all([
          (async () => { let offset = 0; while (true) { const res = await fetchAdminKnowledgeTopics(100, offset); allTopics.push(...res.items); offset += res.items.length; if (!res.items.length || offset >= res.total) break; } })(),
          (async () => { allSpecialties = await fetchAdminSpecialties(); })(),
          (async () => { let offset = 0; while (true) { const res = await fetchMedicalRecords(100, offset); allRecords.push(...res.items); offset += res.items.length; if (!res.items.length || offset >= res.total) break; } })(),
          (async () => { let offset = 0; while (true) { const res = await fetchCaseRubrics(100, offset); allRubrics.push(...res.items); offset += res.items.length; if (!res.items.length || offset >= res.total) break; } })(),
          (async () => { let offset = 0; while (true) { const res = await fetchCompetencyFrameworks(100, offset); frameworkIds.push(...res.items.map((fw) => fw.id)); offset += res.items.length; if (!res.items.length || offset >= res.total) break; } })(),
        ]);
        const frameworkTrees = await Promise.all(frameworkIds.map((id) => fetchTrainingTree(id)));
        if (!cancelled) { setRecords(allRecords); setRubrics(allRubrics); setTrees(frameworkTrees); setTopics(allTopics); setSpecialties(allSpecialties); }
      } catch (err) { if (!cancelled) setOptionError(err instanceof Error ? err.message : "Không tải được danh sách lựa chọn."); }
      finally { if (!cancelled) setLoading(false); }
    };
    loadOptions();
    return () => { cancelled = true; };
  }, []);

  const selectRubric = async (id: string) => {
    setLoading(true); setError("");
    try {
      const rubric = await fetchCaseRubric(id);
      setForm((prev) => ({ ...prev, rubric_id: id, rubric_version: rubric.version }));
      setCriteria(rubric.criterias.map((criterion) => ({ ...criterion, topic_codes: [], competency_refs: [], irt: null, observations: [], questions: [] })));
      setIrtLists({});
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được rubric."); }
    finally { setLoading(false); }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || loading) return;
    setError("");
    if (!form.code.trim() || !form.title.trim() || !form.medical_record_id || !form.rubric_id) { setError("Vui lòng nhập mã, tiêu đề và chọn bệnh án, rubric."); return; }
    try {
      const payload: CaseConfigPayload = {
        ...form, code: form.code.trim(), title: form.title.trim(),
        criterias: criteria.map((criterion) => {
          const list = irtLists[criterion.criterion_code];
          const irt = criterion.irt ? {
            model: "gpcm" as const, a: criterion.irt.a, b: criterion.irt.b, eta: criterion.irt.eta,
            tau: list?.tau.trim() ? list.tau.split(',').map((value) => value.trim() ? Number(value.trim()) : NaN) : [],
            score_values: list?.scores.trim() ? list.scores.split(',').map((value) => value.trim() ? Number(value.trim()) : NaN) : [],
          } : null;
          if (irt && (!criterion.competency_refs.length || !lines(criterion.topic_codes).length ||
            ![irt.a, irt.b, irt.eta, ...irt.tau, ...irt.score_values].every(Number.isFinite) || irt.a <= 0 ||
            irt.score_values.join(',') !== [...criterion.levels].sort((a, b) => a.level - b.level).map((level) => level.level).join(',') ||
            irt.tau.length !== irt.score_values.length - 1 || Math.abs(irt.tau.reduce((sum, value) => sum + value, 0)) > 1e-6)) {
            throw new Error(`Tiêu chí ${criterion.criterion_code}: IRT cần chủ đề, năng lực, a > 0; mức điểm phải khớp rubric và tổng tau bằng 0.`);
          }
          return {
            criterion_code: criterion.criterion_code, description: criterion.description, topic_codes: lines(criterion.topic_codes), competency_refs: criterion.competency_refs, irt,
            ...(mini ? { observations: criterion.observations || [] } : { questions: (criterion.questions || []).map((question) => ({ ...question, answer_points: question.answer_points.map((point) => ({ ...point, accepted_answer: lines(point.accepted_answer) })) })) }),
          };
        }),
        ...(mini ? { actions: form.actions?.map((action) => ({ ...action, aliases: lines(action.aliases) })), grading_reference: form.grading_reference ? {
          key_findings: lines(form.grading_reference.key_findings), differential_diagnoses: lines(form.grading_reference.differential_diagnoses), red_flags: lines(form.grading_reference.red_flags), management_principles: lines(form.grading_reference.management_principles),
        } : undefined } : {}),
      };
      if (!mini && form.advance_policy && form.advance_policy.min_questions_per_criterion > form.advance_policy.max_questions_per_criterion) throw new Error("Số câu tối thiểu không được lớn hơn số câu tối đa.");
      setSaving(true);
      if (item) {
        const { code: _code, version: _version, ...content } = payload;
        void _code;
        void _version;
        if (mini) await updateCaseMiniCexConfig(item.id, content); else await updateCaseCbdConfig(item.id, content);
      } else if (mini) await createCaseMiniCexConfig(payload); else await createCaseCbdConfig(payload);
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
      <div className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        <Label className="text-xs font-bold">Rubric áp dụng</Label>
        {readOnly ? <p className="text-sm">{rubrics.find((row) => row.id === form.rubric_id)?.name || form.rubric_id} (v{form.rubric_version})</p> : <Select value={form.rubric_id} onValueChange={(id) => { if (id && id !== form.rubric_id) selectRubric(id); }}>
          <SelectTrigger className="w-full rounded-none bg-white"><SelectValue placeholder="Chọn rubric" /></SelectTrigger>
          <SelectContent>{rubrics.filter((row) => (row.status === "PUBLISHED" && row.assessment_type === (mini ? 'MINI_CEX' : 'CBD')) || row.id === form.rubric_id).map((rubric) => <SelectItem key={rubric.id} value={rubric.id}>{rubric.code} — {rubric.name} (v{rubric.version})</SelectItem>)}</SelectContent>
        </Select>}
        <p className="text-xs text-slate-500">Phiên bản rubric: {form.rubric_version || 'Chưa chọn'}. Đổi rubric sẽ thay danh sách tiêu chí.</p>
      </div>
      {mini ? <div className="space-y-2"><Label className="text-xs font-bold">Độ khó</Label><Select value={form.difficulty_level} onValueChange={(value) => setForm({ ...form, difficulty_level: value || 'Medium' })}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Easy">Dễ</SelectItem><SelectItem value="Medium">Trung bình</SelectItem><SelectItem value="Hard">Khó</SelectItem></SelectContent></Select></div> : <div className="space-y-2"><Label className="text-xs font-bold">Chế độ thảo luận</Label><Select value={form.mode} onValueChange={(value) => { if (value === 'basic' || value === 'advance') setForm({ ...form, mode: value }); }}><SelectTrigger className="w-full rounded-none"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="basic">Cơ bản</SelectItem><SelectItem value="advance">Nâng cao</SelectItem></SelectContent></Select></div>}
      <CaseDetailSection title="Thời gian (giây)" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="grid sm:grid-cols-3 gap-3">{(mini ? [['clinical_encounter_seconds', 'Khám lâm sàng'], ['case_presentation_seconds', 'Trình bày ca'], ['self_assessment_seconds', 'Tự đánh giá']] as const : [['case_discussion_seconds', 'Thảo luận ca'], ['self_assessment_seconds', 'Tự đánh giá']] as const).map(([key, label]) => <Field key={key} label={label} type="number" required min={60} max={14400} value={form.timing[key] ?? ''} onChange={(value) => setForm({ ...form, timing: { ...form.timing, [key]: Number(value) } })} />)}</div>
      </CaseDetailSection>
      {!mini && form.advance_policy && <CaseDetailSection title="Chính sách hỏi nâng cao" className="border border-slate-200 bg-slate-50 p-4 space-y-3">
        {([['min_questions_per_criterion', 'Số câu tối thiểu / tiêu chí', 3], ['max_questions_per_criterion', 'Số câu tối đa / tiêu chí', 6], ['max_total_questions', 'Tổng số câu tối đa', 30]] as const).map(([key, label, max]) => <Field key={key} label={label} type="number" min={1} max={max} required value={form.advance_policy![key]} onChange={(value) => setForm({ ...form, advance_policy: { ...form.advance_policy!, [key]: Number(value) } })} />)}
      </CaseDetailSection>}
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
      <CaseDetailSection title="Tiêu chí đánh giá" className="space-y-4">
        {!criteria.length && <p className="text-sm text-slate-500">Chọn rubric để tải các tiêu chí đánh giá.</p>}
        {criteria.map((criterion, index) => <CaseDetailSection key={criterion.criterion_code} title={`${criterion.criterion_code} \u2014 ${criterion.name}`} className="border border-slate-200 p-4 space-y-4">
          <Field label="Mô tả tiêu chí" multiline value={criterion.description} onChange={(description) => setCriterion(index, { ...criterion, description })} />
          <div className="border border-slate-200 bg-slate-50 p-3 space-y-2">
            <CaseTopicSelector topics={topics} specialties={specialties} selectedTopicCodes={criterion.topic_codes} onChange={(topic_codes) => setCriterion(index, { ...criterion, topic_codes })} />
            <p className="text-[11px] text-slate-500">Lưu ý: Mỗi chủ đề gắn vào tiêu chí bắt buộc phải có ít nhất 1 năng lực chung với khung năng lực của tiêu chí này trong Cây đào tạo.</p>
          </div>
          <div className="border border-slate-200 bg-slate-50 p-3 space-y-2">
            <Label className="text-xs font-bold">Khung năng lực áp dụng</Label>
            <div className="max-h-48 overflow-y-auto space-y-2">{competencyOptions.map((option) => <label key={`${option.ref.framework_id}-${option.ref.competency_code}`} className="flex items-start gap-2 text-xs"><input type="checkbox" checked={criterion.competency_refs.some((ref) => sameRef(ref, option.ref))} onChange={(e) => setCriterion(index, { ...criterion, competency_refs: e.target.checked ? [...criterion.competency_refs, option.ref] : criterion.competency_refs.filter((ref) => !sameRef(ref, option.ref)) })} /><span>{option.name}</span></label>)}</div>
            {criterion.competency_refs.filter((ref) => !competencyOptions.some((option) => sameRef(ref, option.ref))).map((ref) => <p key={`${ref.framework_id}-${ref.competency_code}`} className="text-xs break-all">{ref.framework_id} (v{ref.framework_version}) / {ref.competency_code}</p>)}
          </div>
          <div className="border border-slate-200 bg-slate-50 p-3 space-y-3">
            <h5 className="text-xs font-bold">Tham số IRT (GPCM)</h5>
            {(['a', 'eta'] as const).map((key) => <Field key={key} label={key} type="number" step="any" value={criterion.irt?.[key] ?? ''} onChange={(value) => setCriterion(index, { ...criterion, irt: { ...(criterion.irt || { model: 'gpcm', a: 1, b: 0, eta: 0, tau: [], score_values: [] }), [key]: value ? Number(value) : NaN } })} />)}
            <Field label="tau (cách nhau bởi dấu phẩy)" value={irtLists[criterion.criterion_code]?.tau || ''} onChange={(tau) => { setIrtLists({ ...irtLists, [criterion.criterion_code]: { scores: irtLists[criterion.criterion_code]?.scores || '', tau } }); if (!criterion.irt) setCriterion(index, { ...criterion, irt: { model: 'gpcm', a: 1, b: 0, eta: 0, tau: [], score_values: [] } }); }} />
            <Field label="Mức điểm (cách nhau bởi dấu phẩy)" value={irtLists[criterion.criterion_code]?.scores || ''} onChange={(scores) => { setIrtLists({ ...irtLists, [criterion.criterion_code]: { tau: irtLists[criterion.criterion_code]?.tau || '', scores } }); if (!criterion.irt) setCriterion(index, { ...criterion, irt: { model: 'gpcm', a: 1, b: 0, eta: 0, tau: [], score_values: [] } }); }} />
            {!readOnly && <Button type="button" variant="outline" onClick={() => { setCriterion(index, { ...criterion, irt: null }); setIrtLists({ ...irtLists, [criterion.criterion_code]: { tau: '', scores: '' } }); }}>Xóa tham số IRT</Button>}
          </div>
          {mini ? <div className="space-y-3">
            <h5 className="text-xs font-bold">Mục quan sát</h5>
            {(criterion.observations || []).map((observation, childIndex, items) => <CaseDetailSection key={childIndex} title={`Mục quan sát #${childIndex + 1}`} className="border border-slate-200 bg-slate-50 p-3 space-y-3">
              <Field label="Mô tả quan sát" required multiline value={observation.description} onChange={(description) => setCriterion(index, { ...criterion, observations: items.map((row, i) => i === childIndex ? { ...row, description } : row) })} />
              <Field label="Trọng số" type="number" min={0.000001} step="any" required value={observation.weight} onChange={(value) => setCriterion(index, { ...criterion, observations: items.map((row, i) => i === childIndex ? { ...row, weight: Number(value) } : row) })} />
              <label className="flex gap-2 text-xs"><input type="checkbox" checked={observation.required_in_presentation} onChange={(e) => setCriterion(index, { ...criterion, observations: items.map((row, i) => i === childIndex ? { ...row, required_in_presentation: e.target.checked } : row) })} />Bắt buộc trong trình bày ca</label>
              <LevelFields levels={observation.levels} onChange={(levels) => setCriterion(index, { ...criterion, observations: items.map((row, i) => i === childIndex ? { ...row, levels } : row) })} />
              <Button type="button" variant="outline" onClick={() => setCriterion(index, { ...criterion, observations: items.filter((_, i) => i !== childIndex) })}>Xóa mục quan sát</Button>
            </CaseDetailSection>)}
            {!criterion.is_global && <Button type="button" variant="outline" className="rounded-none" onClick={() => {
              const obsIndex = (criterion.observations || []).length + 1;
              const nextObsCode = `${criterion.criterion_code}-OBS${String(obsIndex).padStart(2, '0')}`;
              setCriterion(index, { ...criterion, observations: [...(criterion.observations || []), { code: nextObsCode, description: '', weight: 1, required_in_presentation: false, levels: criterion.levels.map((level) => ({ ...level })) }] });
            }}>+ Thêm mục quan sát</Button>}
          </div> : <div className="space-y-3">
            <h5 className="text-xs font-bold">Câu hỏi thảo luận</h5>
            {(criterion.questions || []).map((question, childIndex, items) => <CaseDetailSection key={childIndex} title={question.prompt ? (question.prompt.length > 55 ? question.prompt.slice(0, 55) + "..." : question.prompt) : `Câu hỏi #${childIndex + 1}`} className="border border-slate-200 bg-slate-50 p-3 space-y-3">
              {([['prompt', 'Nội dung câu hỏi'], ['difficulty_level', 'Độ khó'], ['reference_answer', 'Đáp án mẫu']] as const).map(([key, label]) => <Field key={key} label={label} required multiline={key === 'prompt' || key === 'reference_answer'} value={question[key]} onChange={(value) => setCriterion(index, { ...criterion, questions: items.map((row, i) => i === childIndex ? { ...row, [key]: value } : row) })} />)}
              <h6 className="text-xs font-bold">Các ý cần đạt</h6>
              {question.answer_points.map((point, pointIndex) => <CaseDetailSection key={pointIndex} title={point.description || `\u00dd c\u1ea7n \u0111\u1ea1t #${pointIndex + 1}`} className="border border-slate-200 p-3 space-y-2">
                <Field label="Mô tả ý cần đạt" required value={point.description} onChange={(description) => setCriterion(index, { ...criterion, questions: items.map((row, i) => i === childIndex ? { ...row, answer_points: row.answer_points.map((entry, j) => j === pointIndex ? { ...entry, description } : entry) } : row) })} />
                <Field label="Câu trả lời chấp nhận (mỗi dòng một mục)" required multiline value={point.accepted_answer.join('\n')} onChange={(value) => setCriterion(index, { ...criterion, questions: items.map((row, i) => i === childIndex ? { ...row, answer_points: row.answer_points.map((entry, j) => j === pointIndex ? { ...entry, accepted_answer: value.split('\n') } : entry) } : row) })} />
                <Field label="Trọng số" type="number" required min={0.000001} step="any" value={point.weight} onChange={(value) => setCriterion(index, { ...criterion, questions: items.map((row, i) => i === childIndex ? { ...row, answer_points: row.answer_points.map((entry, j) => j === pointIndex ? { ...entry, weight: Number(value) } : entry) } : row) })} />
                <Button type="button" variant="outline" onClick={() => setCriterion(index, { ...criterion, questions: items.map((row, i) => i === childIndex ? { ...row, answer_points: row.answer_points.filter((_, j) => j !== pointIndex) } : row) })}>Xóa ý</Button>
              </CaseDetailSection>)}
              <Button type="button" variant="outline" onClick={() => setCriterion(index, { ...criterion, questions: items.map((row, i) => i === childIndex ? { ...row, answer_points: [...row.answer_points, { description: '', accepted_answer: [], weight: 1 }] } : row) })}>+ Thêm ý cần đạt</Button>
              <Button type="button" variant="outline" onClick={() => setCriterion(index, { ...criterion, questions: items.filter((_, i) => i !== childIndex) })}>Xóa câu hỏi</Button>
            </CaseDetailSection>)}
            {!criterion.is_global && <Button type="button" variant="outline" className="rounded-none" onClick={() => {
              const qIndex = (criterion.questions || []).length + 1;
              const nextQCode = `${criterion.criterion_code}-Q${String(qIndex).padStart(2, '0')}`;
              setCriterion(index, { ...criterion, questions: [...(criterion.questions || []), { code: nextQCode, prompt: '', difficulty_level: 'Medium', reference_answer: '', answer_points: [{ description: '', accepted_answer: [], weight: 1 }] }] });
            }}>+ Thêm câu hỏi</Button>}
          </div>}
        </CaseDetailSection>)}
      </CaseDetailSection>
    </fieldset>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="flex justify-end gap-2 border-t border-slate-200 pt-4"><Button type="button" variant="outline" disabled={saving} onClick={onClose} className="rounded-none">{readOnly ? 'Đóng' : 'Hủy bỏ'}</Button>{!readOnly && <Button type="submit" disabled={saving || loading || !!optionError} className="rounded-none bg-[#0A3268] text-white">{saving ? 'Đang lưu...' : item ? 'Lưu thay đổi' : 'Thêm cấu hình'}</Button>}</div>
  </form>;
}
