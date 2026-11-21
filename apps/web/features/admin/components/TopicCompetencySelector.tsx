"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { competencyRefKey, topicCompetencyKey, type TopicCompetencyPair, type TopicCompetencyOption } from "../utils/topic-competency";
import type { QuestionCompetencyRef } from "../types/admin.types";

export function TopicCompetencySelector({ options, selected, topicCodes, competencyRefs, specialties, disabled = false, readOnly = false, onChange }: {
  options: TopicCompetencyOption[]; selected: TopicCompetencyPair[]; topicCodes: string[]; competencyRefs: QuestionCompetencyRef[];
  specialties: { code: string; name: string }[]; disabled?: boolean; readOnly?: boolean; onChange: (pairs: TopicCompetencyPair[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [specialty, setSpecialty] = useState("ALL");
  const selectedKeys = new Set(selected.map(topicCompetencyKey));
  const byKey = new Map(options.map(option => [topicCompetencyKey(option), option]));
  const unmatchedTopics = topicCodes.filter(code => !selected.some(pair => pair.topic_code === code));
  const unmatchedRefs = competencyRefs.filter(ref => !selected.some(pair => competencyRefKey(pair.competency_ref) === competencyRefKey(ref)));
  const query = search.toLocaleLowerCase("vi").trim();
  const filtered = options.filter(option => (specialty === "ALL" || option.specialty_code === specialty) &&
    `${option.topic_code} ${option.topicName} ${option.competency_ref.competency_code} ${option.competencyName} ${option.competencyType} ${option.frameworkName} ${option.domainName}`.toLocaleLowerCase("vi").includes(query));
  function toggle(option: TopicCompetencyOption) {
    const key = topicCompetencyKey(option);
    onChange(selectedKeys.has(key) ? selected.filter(pair => topicCompetencyKey(pair) !== key) : [...selected, option]);
  }
  return <div className="space-y-3 border border-slate-200 bg-slate-50/60 p-4">
    <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-bold text-slate-800">Chủ đề – Năng lực ({selected.length})</h4>{!readOnly && (selected.length > 0 || topicCodes.length > 0 || competencyRefs.length > 0) && <Button type="button" variant="ghost" size="sm" disabled={disabled} className="rounded-none text-xs text-rose-600" onClick={() => onChange([])}>Bỏ chọn tất cả</Button>}</div>
    {selected.length > 0 && <div className="space-y-2">{selected.map(pair => {
      const option = byKey.get(topicCompetencyKey(pair));
      return <div key={topicCompetencyKey(pair)} className="flex items-start justify-between gap-2 border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-[#0A3268]"><div className="min-w-0 space-y-1"><p className="font-semibold break-words">{option?.topicName || pair.topic_code}</p><p className="break-words">{pair.topic_code} · {pair.competency_ref.competency_code} — {option?.competencyName || "Năng lực đã chọn"}</p><p className="text-slate-500">{option?.frameworkName || pair.competency_ref.framework_id} · v{pair.competency_ref.framework_version}</p></div>{!readOnly && <Button type="button" variant="ghost" size="icon" disabled={disabled} className="h-7 w-7 shrink-0 rounded-none" aria-label={`Bỏ chọn ${pair.topic_code} – ${pair.competency_ref.competency_code}`} onClick={() => onChange(selected.filter(item => topicCompetencyKey(item) !== topicCompetencyKey(pair)))}><X className="h-3.5 w-3.5" /></Button>}</div>;
    })}</div>}
    {(unmatchedTopics.length > 0 || unmatchedRefs.length > 0) && <p role="status" className="text-xs text-amber-700">Một số liên kết cũ chưa khớp cây năng lực: {[...unmatchedTopics, ...unmatchedRefs.map(ref => ref.competency_code)].join(", ")}. Chọn lại thẻ để cập nhật liên kết.</p>}
    {!readOnly && <>
      <div className="flex flex-col gap-2 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" /><Input disabled={disabled} aria-label="Tìm chủ đề hoặc năng lực" className="h-9 rounded-none border-slate-200 bg-white pl-8 text-xs" placeholder="Tìm theo tên/mã chủ đề hoặc năng lực..." value={search} onChange={e => setSearch(e.target.value)} /></div><Select disabled={disabled} value={specialty} onValueChange={value => setSpecialty(value || "ALL")}><SelectTrigger className="h-9 w-full rounded-none border-slate-200 bg-white text-xs sm:w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ALL">Tất cả chuyên ngành</SelectItem>{specialties.map(item => <SelectItem key={item.code} value={item.code}>{item.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">{filtered.map(option => {
        const checked = selectedKeys.has(topicCompetencyKey(option));
        return <label key={topicCompetencyKey(option)} className={`flex items-start gap-2 border p-3 text-xs ${checked ? "border-blue-300 bg-blue-50" : "border-slate-200 bg-white hover:border-slate-300"} ${disabled ? "opacity-60" : "cursor-pointer"}`}><input type="checkbox" disabled={disabled} className="mt-0.5 shrink-0" checked={checked} onChange={() => toggle(option)} /><div className="min-w-0 space-y-1"><p className="font-bold leading-snug text-slate-900 break-words">{option.topicName}</p><p className="font-mono text-slate-500">{option.topic_code}</p><p className="font-semibold text-[#0A3268] break-words">{option.competency_ref.competency_code} — {option.competencyName} ? {option.competencyType}</p><p className="text-slate-500 break-words">{option.frameworkName} · v{option.competency_ref.framework_version}</p><p className="text-slate-500">{option.hasIRT ? "Đã cấu hình IRT liên kết" : "Chưa cấu hình IRT liên kết"}</p></div></label>;
      })}</div>
      {!filtered.length && <p className="py-3 text-center text-xs text-slate-500">Không có thẻ phù hợp. Chủ đề cần được gắn năng lực trong phần quản lý chủ đề.</p>}
    </>}
  </div>;
}
