"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdaptiveSession, AdaptiveTopic, Difficulty, fetchActiveAdaptive, fetchAdaptiveTopics, startAdaptive } from "../services/adaptive.api";

export function AdaptiveStartForm() {
  const router = useRouter();
  const [topics, setTopics] = useState<AdaptiveTopic[]>([]);
  const [active, setActive] = useState<AdaptiveSession | null>(null);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [topicSearch, setTopicSearch] = useState("");
  const [max, setMax] = useState(10);
  const [difficulty, setDifficulty] = useState<Difficulty>("MEDIUM");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchAdaptiveTopics(), fetchActiveAdaptive()])
      .then(([options, session]) => {
        if (!cancelled) { setTopics(options); setSelectedTopics(options.map(t => t.code)); setActive(session); }
      })
      .catch(() => { if (!cancelled) setError("Không tải được cấu hình. Vui lòng đóng và mở lại."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);
  const allTopics = topics.length > 0 && selectedTopics.length === topics.length;
  const search = topicSearch.trim().toLocaleLowerCase("vi");
  const filteredTopics = topics.filter(t => `${t.name} ${t.code}`.toLocaleLowerCase("vi").includes(search));
  if (loading) return <p className="p-8 text-center">Đang tải chủ đề…</p>;
  return <form className="max-w-3xl mx-auto space-y-3" onSubmit={async (event) => {
    event.preventDefault();
    if (!selectedTopics.length) { setError("Vui lòng chọn ít nhất một chủ đề."); return; }
    const available = selectedTopics.length === 1 ? topics.find(t => t.code === selectedTopics[0])?.question_count : undefined;
    if (available !== undefined && max > available) {
      setError(`Chủ đề này chỉ có ${available} câu hỏi. Vui lòng giảm số câu tối đa.`); return;
    }
    setStarting(true); setError("");
    try {
      const session = await startAdaptive(topics.filter(t => selectedTopics.includes(t.code)).map(t => t.code), max, difficulty);
      router.push(`/danh-gia/adaptive/${session.id}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      setError(message.includes("Not enough eligible") ? "Không đủ câu hỏi cho các chủ đề đã chọn. Vui lòng giảm số câu tối đa." : "Không thể bắt đầu bài thi. Vui lòng thử lại.");
      const session = await fetchActiveAdaptive().catch(() => null);
      if (session) setActive(session);
      setStarting(false);
    }
  }}>
    {active && <div className="space-y-1 border bg-blue-50 p-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>Bạn có bài đang làm ({active.answered_count}/{active.max_questions} câu).</p>
        <button type="button" className="text-[#0A3268] font-semibold underline" onClick={() => router.push(`/danh-gia/adaptive/${active.id}`)}>Tiếp tục bài cũ</button>
      </div>
      <p>Bắt đầu bài mới sẽ hủy phiên cũ, không chấm điểm phiên đó.</p>
    </div>}
    <fieldset disabled={starting} className="border border-slate-200 bg-slate-50 p-2.5 space-y-2 min-w-0">
      <div className="flex items-center justify-between gap-3">
        <span id="adaptive-topics-title" className="text-xs font-semibold text-slate-800">Chủ đề ({selectedTopics.length} đã chọn)</span>
        <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer shrink-0">
          <span>Tất cả chủ đề</span>
          <input type="checkbox" role="switch" checked={allTopics} disabled={!topics.length} onChange={e => setSelectedTopics(e.target.checked ? topics.map(t => t.code) : [])} className="peer sr-only" />
          <span aria-hidden="true" className="relative h-5 w-9 rounded-full bg-slate-300 transition-colors peer-checked:bg-[#0A3268] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600 after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4" />
        </label>
      </div>
      <input type="search" aria-label="Tìm chủ đề theo tên hoặc mã" placeholder="Tìm chủ đề theo tên hoặc mã…" value={topicSearch} onChange={e => setTopicSearch(e.target.value)} className="w-full border border-slate-200 bg-white p-2 text-xs" />
      <div role="group" aria-labelledby="adaptive-topics-title" className="border border-slate-200 bg-white max-h-64 overflow-y-auto grid sm:grid-cols-2">
        {filteredTopics.map(t => {
          const selected = selectedTopics.includes(t.code);
          return <label key={t.code} title={`${t.name} (${t.code})`} className={`px-2 py-1.5 border-b border-slate-100 flex items-start gap-2 text-xs cursor-pointer transition-colors ${selected ? "bg-blue-50/70 hover:bg-blue-100/50" : "hover:bg-slate-50"}`}>
            <input type="checkbox" checked={selected} onChange={e => setSelectedTopics(previous => e.target.checked ? [...previous, t.code] : previous.filter(code => code !== t.code))} className="mt-0.5 accent-[#0A3268] shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-slate-900 leading-4">{t.name}</span>
              <span className="block text-[10px] font-mono text-slate-500">{t.code}</span>
            </span>
            <span className="text-[11px] text-slate-500 shrink-0">{t.question_count} câu</span>
          </label>;
        })}
        {!filteredTopics.length && <p className="p-4 text-xs text-slate-500">Không tìm thấy chủ đề.</p>}
      </div>
    </fieldset>
    <div className="grid grid-cols-2 gap-3">
    <label className="block text-xs font-medium">Số câu tối đa
      <input type="number" min={1} max={100} required value={max} onChange={e => setMax(e.target.valueAsNumber)} className="block w-full border px-2 py-1.5 mt-1 text-sm" />
    </label>
    <label className="block text-xs font-medium">Độ khó khởi tạo
      <select value={difficulty} onChange={e => setDifficulty(e.target.value as Difficulty)} className="block w-full border px-2 py-1.5 mt-1 text-sm">
        <option value="EASY">Dễ</option><option value="MEDIUM">Trung bình</option><option value="HARD">Khó</option>
      </select>
    </label>
    </div>
    <p className="text-xs text-slate-500">Mỗi lần hiển thị một câu. Độ khó câu tiếp theo thay đổi theo câu trả lời của bạn.</p>
    {error && <p role="alert" className="text-red-600 text-sm">{error}</p>}
    {!topics.length && <p>Chưa có chủ đề có câu hỏi trắc nghiệm được công bố.</p>}
    <button disabled={starting || !selectedTopics.length} className="w-full bg-[#0A3268] text-white py-2 text-sm font-semibold disabled:opacity-50">{starting ? "Đang bắt đầu…" : active ? "Bắt đầu bài mới" : "Bắt đầu làm bài"}</button>
  </form>;
}
