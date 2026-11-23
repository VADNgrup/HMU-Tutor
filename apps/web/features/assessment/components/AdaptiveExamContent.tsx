"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClinicalImages } from "@/features/minicex/components/ClinicalImages";
import { AdaptiveSession, answerAdaptive, fetchAdaptiveSession } from "../services/adaptive.api";

const difficulties = { EASY: "Dễ", MEDIUM: "Trung bình", HARD: "Khó" };

export function AdaptiveExamContent({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<AdaptiveSession | null>(null);
  const [selected, setSelected] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetchAdaptiveSession(sessionId)
      .then(value => { if (!cancelled) { setSession(value); setError(""); } })
      .catch(() => { if (!cancelled) setError("Không tải được bài thi."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [sessionId, retry]);
  const current = session?.items.find(item => !item.answered_at);
  const complete = session?.status === "SUBMITTED";
  return <main className="min-h-screen bg-slate-50">
    <header className="bg-[#0A3268] text-white px-6 py-5 flex items-center justify-between gap-4">
      <h1 className="text-lg font-bold">Trắc nghiệm thích ứng</h1>
      <Link href="/danh-gia" className="text-sm underline">{complete ? "Về trang đánh giá" : "Thoát và làm tiếp sau"}</Link>
    </header>
    <div className="max-w-4xl mx-auto p-6 space-y-5">
      {loading && <p>Đang tải bài thi…</p>}
      {session?.status === "CANCELLED" && <p className="bg-white border p-6">Phiên này đã được hủy khi bạn bắt đầu bài mới. <Link href="/danh-gia" className="underline">Về trang đánh giá</Link></p>}
      {error && <div role="alert" className="bg-red-50 p-4 text-red-700">{error} {!session && <button className="underline ml-3" onClick={() => { setLoading(true); setRetry(r => r + 1); }}>Thử lại</button>}</div>}
      {session && <div className="bg-white border p-4">
        <p className="text-sm">Đã trả lời {session.answered_count}/{session.max_questions} câu</p>
        <progress className="w-full mt-2 accent-blue-900" value={session.answered_count} max={session.max_questions} />
      </div>}
      {complete && session && <section className="bg-white border p-8 text-center space-y-4">
        <h2 className="text-xl font-bold">Đã hoàn thành bài thi</h2>
        <p className="text-3xl font-bold text-[#0A3268]">{session.mcq_score ?? 0}/{session.mcq_max_score}</p>
        <p>Câu trả lời đúng</p>
        <Link href="/danh-gia" className="inline-block bg-[#0A3268] text-white px-5 py-3">Về trang đánh giá</Link>
      </section>}
      {session?.status === "IN_PROGRESS" && current && <form className="bg-white border p-6 space-y-5" onSubmit={async (event) => {
        event.preventDefault(); if (!selected || saving) return;
        setSaving(true); setError("");
        try {
          setSession(await answerAdaptive(session, current.item_id, selected)); setSelected("");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Không lưu được câu trả lời.");
          const latest = await fetchAdaptiveSession(sessionId).catch(() => null);
          if (latest) {
            setSession(latest);
            if (latest.items.find(i => !i.answered_at)?.item_id !== current.item_id) { setSelected(""); setError(""); }
          }
        } finally { setSaving(false); }
      }}>
        <div className="flex justify-between text-sm text-slate-500"><span>Câu {current.question_seq}</span><span>Độ khó: {difficulties[current.difficulty]}</span></div>
        <h2 className="text-lg font-semibold whitespace-pre-wrap">{current.stem}</h2>
        {current.image_url && <ClinicalImages urls={[current.image_url]} alt="Hình ảnh câu hỏi" />}
        <fieldset disabled={saving} className="space-y-3">
          <legend className="sr-only">Chọn một đáp án</legend>
          {current.options?.map(option => <label key={`${current.item_id}-${option.key}`} className={`flex items-start gap-3 border p-4 cursor-pointer ${selected === option.key ? "border-blue-700 bg-blue-50" : "border-slate-200"}`}>
            <input type="radio" name={current.item_id} value={option.key} checked={selected === option.key} onChange={() => setSelected(option.key)} className="mt-1" />
            <span><strong>{option.key}.</strong> {option.text}</span>
          </label>)}
        </fieldset>
        <p className="text-xs text-slate-500">Sau khi xác nhận, bạn không thể sửa câu trả lời này.</p>
        <button disabled={!selected || saving} className="bg-[#0A3268] text-white px-6 py-3 disabled:opacity-50">{saving ? "Đang lưu…" : session.answered_count + 1 === session.max_questions ? "Xác nhận & hoàn thành" : "Xác nhận & câu tiếp theo"}</button>
      </form>}
    </div>
  </main>;
}
