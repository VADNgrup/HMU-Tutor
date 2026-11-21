"use client";

import { useEffect, useState } from "react";
import { generateAutoCode } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CaseDetailSection } from "./CaseDetailSection";
import { CaseTopicSelector } from "./CaseTopicSelector";
import { Spinner } from "@/components/common/Spinner";
import { fetchAdminSpecialties } from "../services/admin.api";
import { allTrainingItems, saveTrainingItem, trainingContent, type TrainingKind, type TrainingItem, type TrainingContent, type FrameworkItem, type TopicItem, type TrainingDomain, type CompetencyType } from "../services/training.api";
import { notifyAdminError, notifyAdminSuccess } from "../utils/admin-error";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-xs font-bold text-slate-700">{label}</span>{children}</label>;
}
const inputClass = "rounded-none border-slate-200 bg-white text-sm";
const selectClass = "h-10 w-full rounded-none border border-slate-200 bg-white px-3 text-sm";
const sectionClass = "border border-slate-200 p-4 space-y-3";
function blank(kind: TrainingKind): TrainingContent {
  const common = { code: generateAutoCode({ framework: "CF-", curriculum: "CUR-", topic: "TOPIC-" }[kind]), name: "" };
  if (kind === "framework") return { ...common, version: 1, major_specialty: "", irt: null, domain_competencies: [] };
  if (kind === "curriculum") return { ...common, version: 1, specialty_code: "", is_active: true, courses: [] };
  return { ...common, specialty_code: "", description: "", keywords: [], graph_version: 1, competency_refs: [], prerequisites: [], similars: [] };
}

export function TrainingConfigForm({ kind, item, readOnly, topicRevision, onManageTopics, onSaved, onClose }: {
  kind: TrainingKind; item?: TrainingItem; readOnly: boolean; topicRevision: number;
  onManageTopics: () => void; onSaved: () => void; onClose: () => void;
}) {
  const [form, setForm] = useState<TrainingContent>(() => item ? structuredClone(trainingContent(item)) : blank(kind));
  const [specialties, setSpecialties] = useState<{ code: string; name: string; major_specialty?: string }[]>([]);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [frameworks, setFrameworks] = useState<FrameworkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [optionError, setOptionError] = useState("");
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true); setOptionError("");
      try {
        const [options, topicItems, frameworkItems] = await Promise.all([
          fetchAdminSpecialties(), kind === "curriculum" ? allTrainingItems("topic") : Promise.resolve([]),
          kind === "topic" ? allTrainingItems("framework", { status: "PUBLISHED" }) : Promise.resolve([]),
        ]);
        if (!cancelled) { setSpecialties(options); setTopics(topicItems.filter((row): row is TopicItem => "competency_refs" in row)); setFrameworks(frameworkItems.filter((row): row is FrameworkItem => "domain_competencies" in row)); }
      } catch (err) { if (!cancelled) setOptionError(err instanceof Error ? err.message : "Không tải được dữ liệu lựa chọn."); }
      finally { if (!cancelled) setLoading(false); }
    }
    void load(); return () => { cancelled = true; };
  }, [kind, topicRevision]);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const content = "keywords" in form ? { ...form, keywords: form.keywords.map(value => value.trim()).filter(Boolean) } : form;
      await saveTrainingItem(kind, content, item?.id); notifyAdminSuccess("Đã lưu cấu hình đào tạo"); onSaved();
    }
    catch (err) { notifyAdminError(err, "Không lưu được cấu hình"); setError(err instanceof Error ? err.message : "Không lưu được cấu hình."); }
    finally { setBusy(false); }
  }
  function changeDomain(index: number, value: TrainingDomain) {
    if ("domain_competencies" in form) setForm({ ...form, domain_competencies: form.domain_competencies.map((row, i) => i === index ? value : row) });
  }
  if (loading) return <Spinner text="Đang tải dữ liệu cấu hình..." />;
  return <form onSubmit={submit} className="space-y-5">
    {optionError && <p role="alert" className="text-sm text-red-600">{optionError}</p>}
    <fieldset disabled={readOnly || busy || !!optionError} className="min-w-0 space-y-5">
      {item && <div className="flex flex-wrap justify-between gap-2 border-b border-slate-200 pb-3 text-xs text-slate-500"><span>Mã tham chiếu: <strong className="font-mono text-slate-700">{item.code}</strong></span><span>Phiên bản: <strong className="font-mono text-slate-700">v{"version" in item ? item.version : item.graph_version}</strong></span></div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mã cấu hình *"><Input className={inputClass} required disabled={!!item && kind === "topic"} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} /></Field>
        {"version" in form && <Field label="Phiên bản *"><Input className={inputClass} type="number" min={1} step={1} required disabled={!!item} value={form.version} onChange={e => setForm({ ...form, version: Number(e.target.value) })} /></Field>}
      </div>
      <Field label="Tên cấu hình *"><Input className={inputClass} required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
      {"major_specialty" in form ? <Field label="Nhóm chuyên ngành *"><Input className={inputClass} list="training-major-specialties" required value={form.major_specialty} onChange={e => setForm({ ...form, major_specialty: e.target.value })} /><datalist id="training-major-specialties">{[...new Set(specialties.map(s => s.major_specialty).filter(Boolean))].map(value => <option key={value} value={value} />)}</datalist></Field> : <Field label="Chuyên ngành *"><select className={selectClass} required value={form.specialty_code} onChange={e => setForm({ ...form, specialty_code: e.target.value })}><option value="">Chọn chuyên ngành</option>{form.specialty_code && !specialties.some(s => s.code === form.specialty_code) && <option>{form.specialty_code}</option>}{specialties.map(s => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}</select></Field>}
      {"domain_competencies" in form && <CaseDetailSection title={`Các miền năng lực (${form.domain_competencies.length})`} className="space-y-4">
        {form.domain_competencies.map((domain, di) => <CaseDetailSection key={di} title={`${domain.code || `Miền ${di + 1}`} — ${domain.name}`} className={sectionClass}>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="Mã miền *"><Input className={inputClass} required value={domain.code} onChange={e => changeDomain(di, { ...domain, code: e.target.value })} /></Field><Field label="Tên miền *"><Input className={inputClass} required value={domain.name} onChange={e => changeDomain(di, { ...domain, name: e.target.value })} /></Field></div>
          {domain.competencies.map((competency, ci) => <CaseDetailSection key={ci} title={`${competency.code || `Năng lực ${ci + 1}`} — ${competency.name}`} className="border border-slate-200 bg-slate-50 p-3 space-y-3">
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Mã năng lực *"><Input className={inputClass} required value={competency.code} onChange={e => changeDomain(di, { ...domain, competencies: domain.competencies.map((c, i) => i === ci ? { ...c, code: e.target.value } : c) })} /></Field><Field label="Tên năng lực *"><Input className={inputClass} required value={competency.name} onChange={e => changeDomain(di, { ...domain, competencies: domain.competencies.map((c, i) => i === ci ? { ...c, name: e.target.value } : c) })} /></Field></div>
            <Field label="Loại năng lực *"><select className={selectClass} required value={competency.type ?? "SKILL"} onChange={e => changeDomain(di, { ...domain, competencies: domain.competencies.map((c, i) => i === ci ? { ...c, type: e.target.value as CompetencyType } : c) })}><option value="SKILL">Kỹ năng (SKILL)</option><option value="KNOWLEDGE">Kiến thức (KNOWLEDGE)</option></select></Field>
            {competency.milestones.map((milestone, mi) => <div key={mi} className="grid items-end gap-3 sm:grid-cols-[120px_1fr_auto]"><Field label="Mức *"><Input className={inputClass} required value={milestone.level} onChange={e => changeDomain(di, { ...domain, competencies: domain.competencies.map((c, i) => i === ci ? { ...c, milestones: c.milestones.map((m, j) => j === mi ? { ...m, level: e.target.value } : m) } : c) })} /></Field><Field label="Mô tả mốc năng lực *"><Textarea className={inputClass} required value={milestone.description} onChange={e => changeDomain(di, { ...domain, competencies: domain.competencies.map((c, i) => i === ci ? { ...c, milestones: c.milestones.map((m, j) => j === mi ? { ...m, description: e.target.value } : m) } : c) })} /></Field>{!readOnly && <Button type="button" variant="ghost" onClick={() => changeDomain(di, { ...domain, competencies: domain.competencies.map((c, i) => i === ci ? { ...c, milestones: c.milestones.filter((_, j) => j !== mi) } : c) })}>Xóa mốc</Button>}</div>)}
            {!readOnly && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => changeDomain(di, { ...domain, competencies: domain.competencies.map((c, i) => i === ci ? { ...c, milestones: [...c.milestones, { level: "", description: "" }] } : c) })}>Thêm mốc năng lực</Button><Button type="button" variant="ghost" className="text-rose-600" onClick={() => changeDomain(di, { ...domain, competencies: domain.competencies.filter((_, i) => i !== ci) })}>Xóa năng lực</Button></div>}
          </CaseDetailSection>)}
          {!readOnly && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => changeDomain(di, { ...domain, competencies: [...domain.competencies, { code: generateAutoCode("COMP-"), name: "", type: "SKILL", irt: null, milestones: [] }] })}>Thêm năng lực</Button><Button type="button" variant="ghost" className="text-rose-600" onClick={() => setForm({ ...form, domain_competencies: form.domain_competencies.filter((_, i) => i !== di) })}>Xóa miền</Button></div>}
        </CaseDetailSection>)}
        {!readOnly && <Button type="button" variant="outline" onClick={() => setForm({ ...form, domain_competencies: [...form.domain_competencies, { code: generateAutoCode("DOMAIN-"), name: "", irt: null, competencies: [] }] })}>Thêm miền năng lực</Button>}
      </CaseDetailSection>}
      {"courses" in form && <>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} />Chương trình đang hoạt động</label>
        <CaseDetailSection title={`Các học phần (${form.courses.length})`} className="space-y-4">
          {form.courses.map((course, ci) => <CaseDetailSection key={ci} title={`${course.code || `Học phần ${ci + 1}`} — ${course.name}`} className={sectionClass}>
            <div className="grid gap-4 sm:grid-cols-3"><Field label="Mã học phần *"><Input className={inputClass} required value={course.code} onChange={e => setForm({ ...form, courses: form.courses.map((c, i) => i === ci ? { ...c, code: e.target.value } : c) })} /></Field><Field label="Tên học phần *"><Input className={inputClass} required value={course.name} onChange={e => setForm({ ...form, courses: form.courses.map((c, i) => i === ci ? { ...c, name: e.target.value } : c) })} /></Field><Field label="Năm học *"><Input className={inputClass} type="number" min={1} step={1} required value={course.round} onChange={e => setForm({ ...form, courses: form.courses.map((c, i) => i === ci ? { ...c, round: Number(e.target.value) } : c) })} /></Field></div>
            <CaseTopicSelector topics={topics.filter(t => t.specialty_code === form.specialty_code || course.topic_codes.includes(t.code))} specialties={specialties} selectedTopicCodes={course.topic_codes} onChange={topic_codes => setForm({ ...form, courses: form.courses.map((c, i) => i === ci ? { ...c, topic_codes } : c) })} />
            {!readOnly && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={onManageTopics}>Quản lý chủ đề</Button><Button type="button" variant="ghost" className="text-rose-600" onClick={() => setForm({ ...form, courses: form.courses.filter((_, i) => i !== ci) })}>Xóa học phần</Button></div>}
          </CaseDetailSection>)}
          {!readOnly && <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => setForm({ ...form, courses: [...form.courses, { code: generateAutoCode("COURSE-"), name: "", round: 1, topic_codes: [] }] })}>Thêm học phần</Button><Button type="button" variant="outline" onClick={onManageTopics}>Quản lý chủ đề</Button></div>}
        </CaseDetailSection>
      </>}
      {"competency_refs" in form && <>
        <Field label="Mô tả chủ đề"><Textarea className={inputClass} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></Field>
        <Field label="Từ khóa (mỗi dòng một từ khóa)"><Textarea className={inputClass} value={form.keywords.join("\n")} onChange={e => setForm({ ...form, keywords: e.target.value.split("\n") })} /></Field>
        <CaseDetailSection title={`Năng lực liên quan (${form.competency_refs.length})`} className="space-y-3">
          {frameworks.map(framework => <CaseDetailSection key={framework.id} title={`${framework.name} · v${framework.version}`} className={sectionClass}>
            {framework.domain_competencies.map(domain => <div key={domain.code} className="space-y-2"><p className="text-sm font-bold">{domain.code} — {domain.name}</p>{domain.competencies.map(competency => {
              const matches = (ref: typeof form.competency_refs[number]) => ref.framework_id === framework.id && ref.framework_version === framework.version && ref.competency_code === competency.code;
              return <label key={competency.code} className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.competency_refs.some(matches)} onChange={e => setForm({ ...form, competency_refs: e.target.checked ? [...form.competency_refs, { framework_id: framework.id, framework_version: framework.version, competency_code: competency.code, irt: null }] : form.competency_refs.filter(ref => !matches(ref)) })} /><span>{competency.code} — {competency.name}</span></label>;
            })}</div>)}
          </CaseDetailSection>)}
          {!frameworks.length && <p className="text-sm text-slate-500">Chưa có khung năng lực để liên kết.</p>}
        </CaseDetailSection>
      </>}
    </fieldset>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="flex justify-end gap-3 border-t border-slate-200 pt-5"><Button type="button" variant="outline" disabled={busy} className="h-10 rounded-none px-5" onClick={onClose}>Đóng</Button>{!readOnly && <Button type="submit" disabled={busy || !!optionError} className="h-10 rounded-none bg-[#0A3268] px-5 font-bold">{busy ? "Đang lưu..." : "Lưu cấu hình"}</Button>}</div>
  </form>;
}
