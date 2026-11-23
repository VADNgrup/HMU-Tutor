"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BrainCircuit,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  LogOut,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import {
  fetchAdaptiveSession,
  submitAdaptiveAnswer,
} from "../services/assessment.api";
import {
  AdaptiveSessionResponse,
  SessionQuestionItem,
} from "../types/assessment.types";

export function AdaptiveExamContent({ sessionId }: { sessionId: string }) {
  const router = useRouter();

  const [session, setSession] = useState<AdaptiveSessionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [answering, setAnswering] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await fetchAdaptiveSession(sessionId);
        setSession(data);
        const lastItem = data.items?.[data.items.length - 1];
        if (lastItem?.user_answer?.mcq_selected) {
          setSelectedOption(lastItem.user_answer.mcq_selected);
        } else {
          setSelectedOption("");
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Không tìm thấy phiên thích ứng"
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [sessionId]);

  const currentItem: SessionQuestionItem | undefined =
    session?.items?.[session.items.length - 1];

  const handleSelectOption = (key: string) => {
    if (currentItem?.answered_at || answering || session?.status === "SUBMITTED") {
      return;
    }
    setSelectedOption(key);
  };

  const handleAnswer = async () => {
    if (!session || !currentItem || !selectedOption || answering) return;
    try {
      setAnswering(true);
      setErrorMsg(null);
      const updated = await submitAdaptiveAnswer(sessionId, {
        expected_version: session.version,
        item_id: currentItem.item_id,
        mcq_selected: selectedOption,
      });
      setSession(updated);
      const nextItem = updated.items?.[updated.items.length - 1];
      if (nextItem && nextItem.item_id !== currentItem.item_id) {
        setSelectedOption("");
      } else if (nextItem?.user_answer?.mcq_selected) {
        setSelectedOption(nextItem.user_answer.mcq_selected);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Không thể gửi câu trả lời"
      );
    } finally {
      setAnswering(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="w-10 h-10 animate-spin text-cyan-700 mb-3" />
        <p className="text-sm font-medium text-slate-600">
          Đang tải câu hỏi thích ứng...
        </p>
      </div>
    );
  }

  if (errorMsg && !session) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white border border-slate-200 p-8 max-w-md w-full shadow-lg space-y-4">
          <XCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Không thể tải bài làm</h2>
          <p className="text-xs text-slate-500">{errorMsg}</p>
          <button
            type="button"
            onClick={() => router.push("/danh-gia")}
            className="w-full py-2 bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition cursor-pointer"
          >
            Quay lại trang Lượng giá
          </button>
        </div>
      </div>
    );
  }

  if (!session) return null;

  const isCompleted = session.status === "SUBMITTED";
  const progressPercent = Math.min(
    100,
    Math.round((session.answered_count / session.max_questions) * 100)
  );

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans">
      <header className="h-14 border-b border-slate-200 bg-white sticky top-0 z-40 px-4 sm:px-6 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-cyan-700 text-white flex items-center justify-center">
            <BrainCircuit className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-800 bg-cyan-50 border border-cyan-200 px-1.5 py-0.2">
                Thích ứng 1-1
              </span>
              <span className="text-xs font-bold text-slate-800">
                Luyện tập Thích ứng
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Chủ đề: {session.topic_codes.join(", ")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5">
            <Layers className="w-3.5 h-3.5 text-cyan-700" />
            <span>
              Tiến độ: <strong>{session.answered_count}</strong> /{" "}
              {session.max_questions} câu
            </span>
          </div>
          <Link
            href="/danh-gia"
            className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-medium transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Rời phòng</span>
          </Link>
        </div>
      </header>

      <div className="w-full bg-slate-200 h-1">
        <div
          className="bg-cyan-600 h-1 transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="font-bold underline ml-2 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {isCompleted ? (
          <div className="bg-white border border-slate-200 p-8 shadow-sm text-center space-y-6">
            <div className="w-16 h-16 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-full flex items-center justify-center mx-auto">
              <Trophy className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900">
                Hoàn thành bài luyện tập thích ứng!
              </h2>
              <p className="text-xs text-slate-500">
                Hệ thống đã ghi nhận năng lực và cập nhật tiến trình học tập của bạn.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-lg mx-auto text-left">
              <div className="border border-slate-100 bg-slate-50 p-4">
                <span className="text-[11px] text-slate-500 block">Điểm số</span>
                <span className="text-lg font-bold text-slate-900">
                  {session.mcq_score ?? 0} / {session.mcq_max_score}
                </span>
              </div>
              <div className="border border-slate-100 bg-slate-50 p-4">
                <span className="text-[11px] text-slate-500 block">Số câu hoàn thành</span>
                <span className="text-lg font-bold text-slate-900">
                  {session.answered_count} câu
                </span>
              </div>
              <div className="border border-slate-100 bg-slate-50 p-4 col-span-2 sm:col-span-1">
                <span className="text-[11px] text-slate-500 block">Tỷ lệ chính xác</span>
                <span className="text-lg font-bold text-emerald-600">
                  {session.mcq_max_score > 0
                    ? Math.round(((session.mcq_score || 0) / session.mcq_max_score) * 100)
                    : 0}
                  %
                </span>
              </div>
            </div>

            <div className="pt-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => router.push("/danh-gia")}
                className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition cursor-pointer"
              >
                Về danh sách bài thi
              </button>
            </div>
          </div>
        ) : currentItem ? (
          <div className="bg-white border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Câu hỏi {session.items.length} / {session.max_questions}
                </span>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 border border-cyan-200 text-cyan-800 bg-cyan-50">
                  Độ khó: {currentItem.difficulty}
                </span>
                {currentItem.selection_topic_code && (
                  <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-100 text-slate-600 border border-slate-200">
                    {currentItem.selection_topic_code}
                  </span>
                )}
              </div>
              <span className="text-xs text-slate-400">1 câu / lượt trả lời</span>
            </div>

            <div className="p-6 space-y-6">
              <div className="text-sm sm:text-base font-medium text-slate-900 leading-relaxed">
                {currentItem.stem}
              </div>

              {currentItem.image_url && (
                <div className="my-4 border border-slate-200 p-2 bg-slate-50 max-w-md">
                  <img
                    src={currentItem.image_url}
                    alt="Question visual"
                    className="w-full object-contain max-h-60"
                  />
                </div>
              )}

              <div className="space-y-3 pt-2">
                {currentItem.options?.map((opt) => {
                  const isSelected = selectedOption === opt.key;
                  const isLocked = Boolean(currentItem.answered_at);
                  const isCorrect = currentItem.score === 1 && isSelected;
                  const isWrong = currentItem.score === 0 && isSelected;

                  return (
                    <div
                      key={opt.key}
                      onClick={() => handleSelectOption(opt.key)}
                      className={`p-3.5 border transition-all flex items-start gap-3 cursor-pointer ${
                        isSelected
                          ? isLocked
                            ? isCorrect
                              ? "border-emerald-500 bg-emerald-50/70"
                              : "border-rose-500 bg-rose-50/70"
                            : "border-cyan-600 bg-cyan-50/50"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                      } ${isLocked ? "cursor-default" : ""}`}
                    >
                      <div
                        className={`w-6 h-6 shrink-0 flex items-center justify-center text-xs font-bold border ${
                          isSelected
                            ? isLocked
                              ? isCorrect
                                ? "bg-emerald-600 text-white border-emerald-600"
                                : "bg-rose-600 text-white border-rose-600"
                              : "bg-cyan-700 text-white border-cyan-700"
                            : "bg-white text-slate-700 border-slate-300"
                        }`}
                      >
                        {opt.key}
                      </div>
                      <div className="text-xs sm:text-sm text-slate-800 pt-0.5 leading-normal flex-1">
                        {opt.text}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-cyan-600" />
                  <span>
                    Hệ thống sẽ chấm và tự chọn câu hỏi tiếp theo dựa trên kết quả của bạn.
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!selectedOption || answering || Boolean(currentItem.answered_at)}
                  onClick={handleAnswer}
                  className="px-6 py-2.5 bg-cyan-800 hover:bg-cyan-900 text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {answering ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang nộp & Chọn câu tiếp...</span>
                    </>
                  ) : (
                    <span>Xác nhận & Sang câu tiếp theo</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
