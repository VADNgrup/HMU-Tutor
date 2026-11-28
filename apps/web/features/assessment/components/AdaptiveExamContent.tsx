"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, ArrowLeft, Sparkles } from "lucide-react";
import { ClinicalImages } from "@/features/minicex/components/ClinicalImages";
import { AdaptiveSession, answerAdaptive, fetchAdaptiveSession } from "../services/adaptive.api";
import { AdaptiveResults } from "./AdaptiveResults";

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
    <header className="bg-[#0A3268] text-white px-6 py-4 flex items-center justify-between gap-4 border-b border-blue-900/50 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 bg-white/10 border border-white/20 flex items-center justify-center text-cyan-300">
          <Sparkles className="w-4 h-4" />
        </div>
        <div>
          <h1 className="text-base sm:text-lg font-bold leading-tight">Trắc nghiệm thích ứng</h1>
          <p className="text-[11px] text-blue-200">Adaptive Multiple Choice Questions</p>
        </div>
      </div>

      <Link
        href="/danh-gia"
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/20 hover:text-white border border-white/20 transition-all cursor-pointer shadow-2xs"
      >
        {complete ? (
          <>
            <ArrowLeft className="w-3.5 h-3.5 text-blue-200" />
            <span>Về trang đánh giá</span>
          </>
        ) : (
          <>
            <LogOut className="w-3.5 h-3.5 text-rose-300" />
            <span>Thoát và làm tiếp sau</span>
          </>
        )}
      </Link>
    </header>
    <div className="max-w-4xl mx-auto p-6 space-y-5">
      {loading && <p>Đang tải bài thi…</p>}
      {session?.status === "CANCELLED" && <p className="bg-white border p-6">Phiên này đã được hủy khi bạn bắt đầu bài mới. <Link href="/danh-gia" className="underline">Về trang đánh giá</Link></p>}
      {error && <div role="alert" className="bg-red-50 p-4 text-red-700">{error} {!session && <button className="underline ml-3" onClick={() => { setLoading(true); setRetry(r => r + 1); }}>Thử lại</button>}</div>}
      {session && (
        <div className="bg-white border border-slate-200 p-4 shadow-2xs space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-slate-600">Tiến độ bài làm</span>
            <span className="font-bold text-[#0A3268]">
              Đã trả lời {session.answered_count} / {session.max_questions} câu
            </span>
          </div>
          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, (session.answered_count / session.max_questions) * 100)}%`,
              }}
            />
          </div>
        </div>
      )}
      {complete && session && <section className="bg-white border p-8 text-center space-y-4">
        <h2 className="text-xl font-bold">Đã hoàn thành bài thi</h2>
        <p className="text-3xl font-bold text-[#0A3268]">{session.mcq_score ?? 0}/{session.mcq_max_score}</p>
        <p>Câu trả lời đúng</p>
        <Link href="/danh-gia" className="inline-block bg-[#0A3268] text-white px-5 py-3">Về trang đánh giá</Link>
      </section>}
      {complete && session && <AdaptiveResults session={session} />}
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
