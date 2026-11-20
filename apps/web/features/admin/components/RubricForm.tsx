"use client";

import { CaseDetailSection } from "./CaseDetailSection";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { assessmentTypeLabels, evidenceTypeLabels, evidenceTypes, saveRubric, type AssessmentType, type RubricContent, type RubricCriterion, type RubricDetail } from "../services/rubric.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";

const fieldClass = "w-full min-h-24 rounded-none border-slate-200 bg-white text-sm leading-relaxed";
const blankCriterion = (): RubricCriterion => ({ criterion_code: "", name: "", description: "", weight: 1, is_required: true, is_global: false, assessable_in_text: true, question_addressable: false, focus_areas: [], evidence_requirements: [], levels: [{ level: 1, label: "", descriptor: "" }] });
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block space-y-1.5 text-xs font-bold text-slate-700">{label}{children}</label>; }
export function RubricForm({ item, readOnly, onClose, onSaved }: { item?: RubricDetail; readOnly: boolean; onClose: () => void; onSaved: () => void }) {
  const [content, setContent] = useState<RubricContent>(item ? { name: item.name, description: item.description, assessment_type: item.assessment_type, criterias: structuredClone(item.criterias) } : { name: "", description: "", assessment_type: "MINI_CEX", criterias: [blankCriterion()] });
  const [code, setCode] = useState(item?.code ?? "");
  const [version, setVersion] = useState(item?.version ?? "1.0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function changeCriterion(index: number, patch: Partial<RubricCriterion>) { setContent(prev => ({ ...prev, criterias: prev.criterias.map((c, i) => i === index ? { ...c, ...patch } : c) })); }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError("");
    const duplicate = (values: (string | number)[]) => new Set(values).size !== values.length;
    if (duplicate(content.criterias.map(c => c.criterion_code.trim())) || content.criterias.some(c => !c.levels.length || duplicate(c.levels.map(l => l.level)) || duplicate(c.evidence_requirements.map(e => e.requirement_code.trim())))) { setError("Mã tiêu chí, mã bằng chứng và số mức đánh giá phải duy nhất trong phạm vi tương ứng; mỗi tiêu chí cần ít nhất một mức."); return; }
    setBusy(true);
    try { await saveRubric(content, { code: code.trim(), version: version.trim() }, item?.id); notifyAdminSuccess("Đã lưu bộ tiêu chí"); onSaved(); }
    catch (err) { notifyAdminError(err, "Không thể lưu bộ tiêu chí"); setError(err instanceof Error ? err.message : "Không thể lưu bộ tiêu chí."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="space-y-5">
    <fieldset disabled={readOnly || busy} className="min-w-0 space-y-5">
      {item && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-xs text-slate-500"><span>Mã tham chiếu: <strong className="font-mono text-slate-700">{item.code}</strong></span><span>Phiên bản: <strong className="font-mono text-slate-700">v{item.version}</strong></span></div>}
      {!item && <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mã bộ tiêu chí *"><Input className="rounded-none border-slate-200 bg-white text-sm" required pattern=".*\S.*" value={code} disabled={!!item} onChange={e => setCode(e.target.value)} /></Field>
        <Field label="Phiên bản *"><Input className="rounded-none border-slate-200 bg-white text-sm" required pattern=".*\S.*" value={version} disabled={!!item} onChange={e => setVersion(e.target.value)} /></Field>
      </div>}
      <Field label="Tên bộ tiêu chí *"><Input className="rounded-none border-slate-200 bg-white text-sm" placeholder="Nhập tên bộ tiêu chí lượng giá..." required pattern=".*\S.*" value={content.name} onChange={e => setContent({ ...content, name: e.target.value })} /></Field>
      <Field label="Loại đánh giá"><Select value={content.assessment_type} disabled={readOnly || busy} onValueChange={value => { if (value) setContent({ ...content, assessment_type: value as AssessmentType }); }}><SelectTrigger className="w-full rounded-none border-slate-200 bg-white text-sm"><SelectValue /></SelectTrigger><SelectContent>{["MINI_CEX", "CBD", "DOPS"].map(t => <SelectItem key={t} value={t}>{assessmentTypeLabels[t as AssessmentType]}</SelectItem>)}</SelectContent></Select></Field>
      <Field label="Mô tả *"><Textarea required className={fieldClass} value={content.description} onChange={e => setContent({ ...content, description: e.target.value })} /></Field>
      <CaseDetailSection title={`Tiêu chí đánh giá (${content.criterias.length})`} className="space-y-4">
      {content.criterias.map((criterion, index) => <CaseDetailSection key={index} title={`${criterion.criterion_code || index + 1} — ${criterion.name}`} className="border border-slate-200 p-4 space-y-4">
        <div className="flex justify-between items-center"><h4 className="font-semibold">Tiêu chí {index + 1}</h4>{!readOnly && <Button type="button" variant="ghost" onClick={() => setContent({ ...content, criterias: content.criterias.filter((_, i) => i !== index) })}>Xóa tiêu chí</Button>}</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Mã tiêu chí *"><Input className="rounded-none border-slate-200 bg-white text-sm" required pattern=".*\S.*" value={criterion.criterion_code} onChange={e => changeCriterion(index, { criterion_code: e.target.value })} /></Field>
          <Field label="Tên tiêu chí *"><Input className="rounded-none border-slate-200 bg-white text-sm" required pattern=".*\S.*" value={criterion.name} onChange={e => changeCriterion(index, { name: e.target.value })} /></Field>
          <Field label="Trọng số *"><Input className="rounded-none border-slate-200 bg-white text-sm" type="number" min={0} step="any" required value={criterion.weight} onChange={e => changeCriterion(index, { weight: Number(e.target.value) })} /></Field>
        </div>
        <Field label="Mô tả tiêu chí *"><Textarea required className={fieldClass} value={criterion.description} onChange={e => changeCriterion(index, { description: e.target.value })} /></Field>
        <div className="flex flex-wrap gap-4 text-sm">{([['is_required', 'Bắt buộc'], ['is_global', 'Đánh giá tổng thể'], ['assessable_in_text', 'Chấm qua văn bản'], ['question_addressable', 'Cho phép hỏi bổ sung']] as const).map(([key, label]) => <label key={key} className="flex gap-2"><input type="checkbox" checked={criterion[key]} onChange={e => changeCriterion(index, { [key]: e.target.checked })} />{label}</label>)}</div>
        <Field label="Trọng tâm (mỗi dòng một nội dung)"><Textarea className={fieldClass} value={criterion.focus_areas.join('\n')} onChange={e => changeCriterion(index, { focus_areas: e.target.value.split('\n') })} /></Field>
        <CaseDetailSection title="Các mức đánh giá" className="space-y-3">
        {criterion.levels.map((level, li) => <CaseDetailSection key={li} title={`${level.level}: ${level.label}`} className="border border-slate-200 p-3 space-y-2">
          <div className="grid gap-4 sm:grid-cols-[120px_1fr]"><Field label="Mức *"><Input className="rounded-none border-slate-200 bg-white text-sm" type="number" min={1} step={1} required value={level.level} onChange={e => changeCriterion(index, { levels: criterion.levels.map((l, i) => i === li ? { ...l, level: Number(e.target.value) } : l) })} /></Field>
          <Field label="Nhãn *"><Input className="rounded-none border-slate-200 bg-white text-sm" required pattern=".*\S.*" value={level.label} onChange={e => changeCriterion(index, { levels: criterion.levels.map((l, i) => i === li ? { ...l, label: e.target.value } : l) })} /></Field></div>
          <Field label="Mô tả hành vi *"><Textarea required className={fieldClass} value={level.descriptor} onChange={e => changeCriterion(index, { levels: criterion.levels.map((l, i) => i === li ? { ...l, descriptor: e.target.value } : l) })} /></Field>
          {!readOnly && <Button type="button" variant="ghost" disabled={criterion.levels.length <= 1} onClick={() => changeCriterion(index, { levels: criterion.levels.filter((_, i) => i !== li) })}>Xóa mức</Button>}
        </CaseDetailSection>)}
        {!readOnly && <Button type="button" variant="outline" onClick={() => changeCriterion(index, { levels: [...criterion.levels, { level: Math.max(0, ...criterion.levels.map(l => l.level)) + 1, label: "", descriptor: "" }] })}>Thêm mức</Button>}
        </CaseDetailSection><CaseDetailSection title="Yêu cầu bằng chứng" className="space-y-3">
        {criterion.evidence_requirements.map((evidence, ei) => <CaseDetailSection key={ei} title={evidence.requirement_code || `#${ei + 1}`} className="border border-slate-200 bg-slate-50 p-3 space-y-3">
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Mã bằng chứng *"><Input className="rounded-none border-slate-200 bg-white text-sm" required pattern=".*\S.*" value={evidence.requirement_code} onChange={e => changeCriterion(index, { evidence_requirements: criterion.evidence_requirements.map((v, i) => i === ei ? { ...v, requirement_code: e.target.value } : v) })} /></Field>
          <Field label="Loại tương tác"><select className="h-10 w-full rounded-none border border-slate-200 bg-white px-3 text-sm" value={evidence.evidence_type} onChange={e => changeCriterion(index, { evidence_requirements: criterion.evidence_requirements.map((v, i) => i === ei ? { ...v, evidence_type: e.target.value as typeof evidence.evidence_type } : v) })}>{evidenceTypes.map(t => <option key={t} value={t}>{evidenceTypeLabels[t]}</option>)}</select></Field></div>
          <Field label="Mô tả bằng chứng *"><Textarea required className={fieldClass} value={evidence.description} onChange={e => changeCriterion(index, { evidence_requirements: criterion.evidence_requirements.map((v, i) => i === ei ? { ...v, description: e.target.value } : v) })} /></Field>
          <div className="flex items-center gap-4"><label className="flex gap-2 text-sm"><input type="checkbox" checked={evidence.required} onChange={e => changeCriterion(index, { evidence_requirements: criterion.evidence_requirements.map((v, i) => i === ei ? { ...v, required: e.target.checked } : v) })} />Bắt buộc</label>{!readOnly && <Button type="button" variant="ghost" onClick={() => changeCriterion(index, { evidence_requirements: criterion.evidence_requirements.filter((_, i) => i !== ei) })}>Xóa bằng chứng</Button>}</div>
        </CaseDetailSection>)}
        {!readOnly && <Button type="button" variant="outline" onClick={() => changeCriterion(index, { evidence_requirements: [...criterion.evidence_requirements, { requirement_code: "", evidence_type: "MESSAGE", description: "", required: true }] })}>Thêm bằng chứng</Button>}
        </CaseDetailSection>
      </CaseDetailSection>)}
      {!readOnly && <Button type="button" variant="outline" onClick={() => setContent({ ...content, criterias: [...content.criterias, blankCriterion()] })}>Thêm tiêu chí</Button>}
      </CaseDetailSection>
    </fieldset>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5"><Button type="button" variant="outline" className="h-10 rounded-none border-slate-200 px-5" disabled={busy} onClick={onClose}>Đóng</Button>{!readOnly && <Button type="submit" disabled={busy} className="h-10 rounded-none bg-[#0A3268] px-5 font-bold hover:bg-blue-800">{busy ? "Đang lưu..." : "Lưu bộ tiêu chí"}</Button>}</div>
  </form>;
}
