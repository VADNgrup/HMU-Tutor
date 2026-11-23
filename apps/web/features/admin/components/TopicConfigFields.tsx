"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import type { FrameworkItem, TopicContent, TopicItem } from "../services/training.api";

type Relation = TopicContent["prerequisites"][number];
const controlClass = "w-full rounded-none border border-slate-200 bg-white p-2 text-sm";

function TopicRelations({ title, topics, value, onChange }: {
  title: string;
  topics: TopicItem[];
  value: Relation[];
  onChange: (value: Relation[]) => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const available = topics.filter(topic =>
    !value.some(relation => relation.topic_code === topic.code) &&
    `${topic.code} ${topic.name}`.toLowerCase().includes(query));

  function update(code: string, change: Partial<Relation>) {
    onChange(value.map(relation => relation.topic_code === code ? { ...relation, ...change } : relation));
  }

  return (
    <section className="space-y-3 border border-slate-200 p-4">
      <h3 className="text-sm font-bold">{title} ({value.length})</h3>
      <Input aria-label={`Tìm ${title.toLowerCase()}`} placeholder="Tìm theo tên hoặc mã chủ đề" value={search} onChange={event => setSearch(event.target.value)} />
      <select
        aria-label={`Thêm ${title.toLowerCase()}`}
        className={controlClass}
        value=""
        onChange={event => {
          if (event.target.value) onChange([...value, { topic_code: event.target.value, weight: 1, rationale: "", status: "ACTIVE" }]);
        }}
      >
        <option value="">-- Chọn chủ đề để thêm --</option>
        {available.map(topic => <option key={topic.code} value={topic.code}>{topic.name} ({topic.code})</option>)}
      </select>
      {value.map(relation => (
        <div key={relation.topic_code} className="space-y-3 border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">{topics.find(topic => topic.code === relation.topic_code)?.name || relation.topic_code}</span>
            <Button type="button" variant="ghost" onClick={() => onChange(value.filter(row => row.topic_code !== relation.topic_code))}>Gỡ bỏ</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">Trọng số
              <Input type="number" min={0} step="any" required value={relation.weight} onChange={event => update(relation.topic_code, { weight: Number(event.target.value) })} />
            </label>
            <label className="space-y-1 text-sm">Trạng thái
              <select className={controlClass} value={relation.status} onChange={event => update(relation.topic_code, { status: event.target.value })}>
                <option value="ACTIVE">Áp dụng</option>
                <option value="INACTIVE">Tạm ngưng</option>
                {!["ACTIVE", "INACTIVE"].includes(relation.status) && <option value={relation.status}>{relation.status}</option>}
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-sm">Lý do liên kết
            <Textarea value={relation.rationale} onChange={event => update(relation.topic_code, { rationale: event.target.value })} />
          </label>
        </div>
      ))}
    </section>
  );
}

export function TopicConfigFields({ form, frameworks, topics, onChange }: {
  form: TopicContent;
  frameworks: FrameworkItem[];
  topics: TopicItem[];
  onChange: (form: TopicContent) => void;
}) {
  const [search, setSearch] = useState("");
  const competencies = frameworks.flatMap(framework => framework.domain_competencies.flatMap(domain =>
    domain.competencies.filter(competency => competency.type === "KNOWLEDGE").map(competency => ({
      ...competency, context: `${framework.name} • ${domain.name}`,
    }))));
  const query = search.trim().toLowerCase();
  const relatedTopics = topics.filter(topic => topic.code !== form.code);

  return (
    <div className="space-y-4">
      <label className="block space-y-2 text-sm font-bold">Mô tả chủ đề
        <Textarea value={form.description} onChange={event => onChange({ ...form, description: event.target.value })} />
      </label>
      <label className="block space-y-2 text-sm font-bold">Từ khóa (phân cách bằng dấu phẩy)
        <Input value={form.keywords.join(",")} onChange={event => onChange({ ...form, keywords: event.target.value.split(",") })} />
      </label>
      <section className="space-y-3 border border-slate-200 p-4">
        <h3 className="text-sm font-bold">Năng lực kiến thức liên kết ({form.competencies.length})</h3>
        <p className="text-xs text-slate-500">Chủ đề chỉ liên kết với năng lực KNOWLEDGE.</p>
        <div className="flex flex-wrap gap-2">
          {form.competencies.map(relation => (
            <Button key={relation.key.competency_code} type="button" variant="outline" onClick={() => onChange({
              ...form, competencies: form.competencies.filter(row => row.key.competency_code !== relation.key.competency_code),
            })}>
              {competencies.find(row => row.code === relation.key.competency_code)?.name || relation.key.competency_code} ×
            </Button>
          ))}
        </div>
        <Input aria-label="Tìm năng lực kiến thức" placeholder="Tìm năng lực theo tên hoặc mã" value={search} onChange={event => setSearch(event.target.value)} />
        <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
          {competencies.filter(competency => `${competency.code} ${competency.name} ${competency.context}`.toLowerCase().includes(query)).map(competency => (
            <label key={competency.code} className="flex items-start gap-2 p-2 text-sm">
              <input type="checkbox" checked={form.competencies.some(row => row.key.competency_code === competency.code)} onChange={event => onChange({
                ...form,
                competencies: event.target.checked
                  ? [...form.competencies, { key: { topic_code: form.code, competency_code: competency.code }, irt: null }]
                  : form.competencies.filter(row => row.key.competency_code !== competency.code),
              })} />
              <span>{competency.name}<span className="block text-xs text-slate-500">{competency.context}</span></span>
            </label>
          ))}
          {!competencies.length && <p className="text-sm text-slate-500">Chưa có năng lực KNOWLEDGE trong khung năng lực.</p>}
        </div>
      </section>
      <TopicRelations title="Chủ đề tiên quyết" topics={relatedTopics} value={form.prerequisites} onChange={prerequisites => onChange({ ...form, prerequisites })} />
      <TopicRelations title="Chủ đề tương tự" topics={relatedTopics} value={form.similars} onChange={similars => onChange({ ...form, similars })} />
    </div>
  );
}
