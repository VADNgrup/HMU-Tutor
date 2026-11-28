"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { CaseDetailSection } from "./CaseDetailSection";
import { TopicCompetencySelector } from "./TopicCompetencySelector";
import { topicCompetencyOptions } from "../utils/topic-competency";
import { allTrainingItems } from "../services/training.api";
import { fetchAdminSpecialties, fetchMedicalRecords, fetchTrainingTree, createCaseCbdConfig, updateCaseCbdConfig } from "../services/admin.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";
import type { CaseCBDConfigItem, CBDQuestion, MedicalRecordSummary, QuestionIRT, TrainingTreeNode } from "../types/admin.types";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1 text-xs font-semibold">{label}{children}</label>;
}
export function IRTFields({ value, onChange, scoreValues = [1, 2, 3, 4, 5] }: { value: QuestionIRT | null; onChange: (value: QuestionIRT | null) => void; scoreValues?: number[] }) {
  return <details className="space-y-2 border border-slate-200 p-3"><summary>IRT (GPCM)</summary>
    {!value ? <Button type="button" variant="outline" onClick={() => onChange({ model: "gpcm", a: 1, b: 0, eta: 0, tau: Array.from({ length: scoreValues.length - 1 }, (_, i) => i - (scoreValues.length - 2) / 2), score_values: scoreValues })}>Cấu hình IRT</Button> : <>
      {(["a", "eta"] as const).map(key => <Field key={key} label={key}><Input type="number" step="any" value={value[key]} onChange={e => onChange({ ...value, [key]: Number(e.target.value) })} /></Field>)}
      {(["tau", "score_values"] as const).map(key => <Field key={key} label={key}><Input defaultValue={value[key].join(", ")} onBlur={e => onChange({ ...value, [key]: e.target.value.split(",").filter(s => s.trim()).map(Number) })} /></Field>)}
      <Button type="button" variant="outline" onClick={() => onChange(null)}>Xóa IRT</Button>
    </>}
  </details>;
}

export function CBDConfigForm({ item, readOnly = false, onSaved, onClose }: {
  item?: CaseCBDConfigItem; readOnly?: boolean; onSaved: () => void; onClose: () => void;
}) {
  const [form, setForm] = useState(() => ({ code: item?.code || `CBD-${Date.now().toString(36).toUpperCase()}`,
    version: item?.version || 1, title: item?.title || "", mode: item?.mode || "basic",
    max_generate_question: item?.max_generate_question ?? 3,
    medical_record_id: item?.medical_record_id || "", medical_record_version: item?.medical_record_version ?? 1,
    timing: item?.timing || { case_discussion_seconds: 900, self_assessment_seconds: 180 },
    skills: item?.skills || {}, questions: item?.questions || [],
  }));
  const [records, setRecords] = useState<MedicalRecordSummary[]>([]);
  const [trees, setTrees] = useState<TrainingTreeNode[]>([]);
  const [topics, setTopics] = useState<{ code: string; name: string; specialty_code: string }[]>([]);
  const [specialties, setSpecialties] = useState<{ code: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [topicItems, frameworks, specialtyItems] = await Promise.all([
          allTrainingItems("topic", { status: "PUBLISHED" }), allTrainingItems("framework", { status: "PUBLISHED" }), fetchAdminSpecialties(),
        ]);
        const recordItems: MedicalRecordSummary[] = [];
        for (let offset = 0; ;) {
          const result = await fetchMedicalRecords(100, offset);
          recordItems.push(...result.items); offset += result.items.length;
          if (!result.items.length || offset >= result.total) break;
        }
        const treeItems = await Promise.all(frameworks.map(f => fetchTrainingTree(f.id)));
        if (!cancelled) { setRecords(recordItems); setTrees(treeItems); setSpecialties(specialtyItems);
          setTopics(topicItems.filter((t): t is typeof t & { specialty_code: string } => "specialty_code" in t)); }
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : String(e)); }
      finally { if (!cancelled) setLoading(false); }
    }
    void load(); return () => { cancelled = true; };
  }, []);
  const options = topicCompetencyOptions(trees, topics);
  const skills = trees.flatMap(t => (t.children || []).flatMap(d => (d.children || []).filter(c => c.competency_type === "SKILL")));
  const update = (index: number, q: CBDQuestion) => setForm({ ...form, questions: form.questions.map((value, i) => i === index ? q : value) });
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const payload = { ...form, questions: form.questions.map(q => ({ ...q, answer_points: q.answer_points.map(p => ({ ...p,
      accepted_answer: p.accepted_answer.map(s => s.trim()).filter(Boolean),
    })) })) };
    try {
      if (item) { const { code: _code, version: _version, ...content } = payload; void _code; void _version; await updateCaseCbdConfig(item.id, content); }
      else await createCaseCbdConfig(payload);
      notifyAdminSuccess("Đã lưu cấu hình CBD"); onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); notifyAdminError(e, "Không lưu được CBD"); }
    finally { setBusy(false); }
  }
  return <form onSubmit={save} className="space-y-4">
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <fieldset disabled={readOnly || busy || loading} className="space-y-4">
      <Field label="Chế độ"><select className="h-10 w-full border border-slate-200" value={form.mode} onChange={event => setForm({ ...form, mode: event.target.value as CaseCBDConfigItem["mode"] })}>
        <option value="basic">Cơ bản</option><option value="advance">Nâng cao</option>
      </select></Field>
      {form.mode === "advance" && <Field label="Số câu hỏi sinh tối đa cho mỗi câu gốc"><Input type="number" min={1} step={1} required value={form.max_generate_question} onChange={event => setForm({ ...form, max_generate_question: Number(event.target.value) })} /></Field>}
      <Field label="Mã cấu hình"><Input value={form.code} disabled={!!item} required onChange={e => setForm({ ...form, code: e.target.value })} /></Field>
      <Field label="Tiêu đề"><Input required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></Field>
      <Field label="Bệnh án"><select className="h-10 w-full border border-slate-200" required value={form.medical_record_id} onChange={e => { const record = records.find(r => r.id === e.target.value); if (record) setForm({ ...form, medical_record_id: record.id, medical_record_version: record.version }); }}>
        <option value="">Chọn bệnh án</option>{records.filter(r => r.is_active || r.id === form.medical_record_id).map(r => <option key={r.id} value={r.id}>{r.title} (v{r.version})</option>)}
      </select></Field>
      <div className="grid gap-3 sm:grid-cols-2">{(["case_discussion_seconds", "self_assessment_seconds"] as const).map(key => <Field key={key} label={key === "case_discussion_seconds" ? "Thời gian thảo luận (giây)" : "Thời gian tự đánh giá (giây)"}><Input type="number" min={60} max={14400} value={form.timing[key]} onChange={e => setForm({ ...form, timing: { ...form.timing, [key]: Number(e.target.value) } })} /></Field>)}</div>
      <CaseDetailSection title="Năng lực SKILL được đánh giá" className="space-y-2">{skills.map(skill => <label key={skill.code} className="flex gap-2 text-sm"><input type="checkbox" checked={skill.code in form.skills} onChange={e => { const selected = { ...form.skills }; if (e.target.checked) selected[skill.code] = null; else delete selected[skill.code]; setForm({ ...form, skills: selected }); }} />{skill.name}</label>)}
        {Object.keys(form.skills).map(code => <div key={code} className="space-y-1"><p className="text-sm">{skills.find(skill => skill.code === code)?.name || code}</p>
          <IRTFields value={form.skills[code] ?? null} onChange={irt => setForm({ ...form, skills: { ...form.skills, [code]: irt } })} />
        </div>)}
      </CaseDetailSection>
      {form.questions.map((q, index) => <CaseDetailSection key={q.code} title={`Câu hỏi ${index + 1}`} className="border border-slate-200 p-4 space-y-3">
        <Field label="Câu hỏi"><Textarea required value={q.prompt} onChange={e => update(index, { ...q, prompt: e.target.value })} /></Field>
        <Field label="Độ khó"><Input required value={q.difficulty_level} onChange={e => update(index, { ...q, difficulty_level: e.target.value })} /></Field>
        <Field label="Đáp án tham chiếu"><Textarea required value={q.reference_answer} onChange={e => update(index, { ...q, reference_answer: e.target.value })} /></Field>
        <TopicCompetencySelector options={options} selected={q.topic_competency} specialties={specialties} readOnly={readOnly}
          onChange={pairs => update(index, { ...q, topic_competency: pairs.map(p => ({ topic_code: p.topic_code, competency_code: p.competency_code })) })} />
        <IRTFields value={q.irt} onChange={irt => update(index, { ...q, irt })} />
        {q.answer_points.map((point, pi) => <div key={pi} className="border border-slate-200 p-3 space-y-2">
          <Field label="Ý cần đạt"><Textarea required value={point.description} onChange={e => update(index, { ...q, answer_points: q.answer_points.map((p, i) => i === pi ? { ...p, description: e.target.value } : p) })} /></Field>
          <Field label="Đáp án chấp nhận (mỗi dòng một đáp án)"><Textarea required value={point.accepted_answer.join("\n")} onChange={e => update(index, { ...q, answer_points: q.answer_points.map((p, i) => i === pi ? { ...p, accepted_answer: e.target.value.split("\n") } : p) })} /></Field>
          <Field label="Trọng số"><Input required type="number" min={0.000001} step="any" value={point.weight} onChange={e => update(index, { ...q, answer_points: q.answer_points.map((p, i) => i === pi ? { ...p, weight: Number(e.target.value) } : p) })} /></Field>
          {!readOnly && <Button type="button" variant="outline" onClick={() => update(index, { ...q, answer_points: q.answer_points.filter((_, i) => i !== pi) })}>Xóa ý</Button>}
        </div>)}
        {!readOnly && <div className="flex gap-2"><Button type="button" variant="outline" onClick={() => update(index, { ...q, answer_points: [...q.answer_points, { description: "", accepted_answer: [], weight: 1 }] })}>Thêm ý cần đạt</Button><Button type="button" variant="outline" onClick={() => setForm({ ...form, questions: form.questions.filter((_, i) => i !== index) })}>Xóa câu hỏi</Button></div>}
      </CaseDetailSection>)}
      {!readOnly && <Button type="button" variant="outline" onClick={() => setForm({ ...form, questions: [...form.questions, { code: `Q-${Date.now().toString(36)}`, prompt: "", difficulty_level: "Medium", reference_answer: "", answer_points: [{ description: "", accepted_answer: [], weight: 1 }], topic_competency: [], irt: null }] })}>Thêm câu hỏi</Button>}
    </fieldset>
    <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Đóng</Button>{!readOnly && <Button type="submit" disabled={busy || loading}>{busy ? "Đang lưu..." : "Lưu"}</Button>}</div>
  </form>;
}
