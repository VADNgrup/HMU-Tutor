import { useEffect, useState } from "react";
import { AdaptiveSession, AdaptiveTopic, fetchAdaptiveTopics } from "../services/adaptive.api";

export function AdaptiveResults({ session }: { session: AdaptiveSession }) {
  const [topics, setTopics] = useState<AdaptiveTopic[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetchAdaptiveTopics().then(value => { if (!cancelled) setTopics(value); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const groups = new Map<string, typeof session.items>();
  for (const item of session.items) {
    if (!item.answered_at) continue;
    const code = item.selection_topic_code ?? "";
    const items = groups.get(code) ?? [];
    items.push(item);
    groups.set(code, items);
  }
  const results = Array.from(groups, ([code, items]) => ({
    code, items,
    name: topics.find(topic => topic.code === code)?.name ?? (code || "Chưa xác định chủ đề"),
    correct: items.filter(item => item.score === item.max_score).length,
    wrong: items.filter(item => item.score !== item.max_score).length,
  })).sort((a, b) => b.wrong - a.wrong || a.name.localeCompare(b.name, "vi"));
  const mostWrong = Math.max(0, ...results.map(result => result.wrong));
  const mostCorrect = Math.max(0, ...results.map(result => result.correct));
  return <section className="bg-white border p-4 sm:p-6 space-y-5">
    <h2 className="text-lg font-bold">Kết quả theo chủ đề (topic)</h2>
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="bg-slate-50"><tr>
          <th scope="col" className="p-3">Chủ đề</th>
          <th scope="col" className="p-3">Đúng</th>
          <th scope="col" className="p-3">Sai</th>
          <th scope="col" className="p-3">Tỷ lệ đúng</th>
        </tr></thead>
        <tbody>{results.map(result => <tr key={result.code} className="border-t">
          <th scope="row" className="p-3 font-medium">{result.name}</th>
          <td className="p-3 text-emerald-700">{result.correct}</td>
          <td className="p-3 text-rose-700">{result.wrong}</td>
          <td className="p-3">{Math.round(result.correct / result.items.length * 100)}%</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}
