"use client";

import { ClinicalImages } from "@/features/minicex/components/ClinicalImages";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Loader2,
  LogOut,
  Menu,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/common/Spinner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  fetchSessionDetail,
  saveSessionAnswers,
  submitTheorySession,
} from "@/features/assessment/services/assessment.api";
import { SessionDetailResponse } from "@/features/assessment/types/assessment.types";

export function ExamContent({ sessionId }: { sessionId: string }) {
  const router = useRouter();

  const [session, setSession] = useState<SessionDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, string>>({});
  const [saAnswers, setSaAnswers] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number | null>(null);

  useEffect(() => {
    async function loadSession() {
      try {
        const data = await fetchSessionDetail(sessionId);
        setSession(data);

        const initialMcq: Record<string, string> = {};
        const initialSa: Record<string, string> = {};

        data.items?.forEach((item) => {
          if (item.type === "MCQ" && item.user_answer?.mcq_selected) {
            initialMcq[item.item_id] = item.user_answer.mcq_selected;
          } else if (item.type === "SA" && item.user_answer?.sa_text) {
            initialSa[item.item_id] = item.user_answer.sa_text;
          }
        });

        setMcqAnswers(initialMcq);
        setSaAnswers(initialSa);

        if (data.expires_at && data.status !== "SUBMITTED") {
          const diff = Math.floor(
            (new Date(data.expires_at).getTime() - new Date().getTime()) / 1000
          );
          setTimeLeftSeconds(diff > 0 ? diff : 0);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Không tìm thấy phiên làm bài");
      } finally {
        setLoading(false);
      }
    }
    loadSession();
  }, [sessionId]);

  useEffect(() => {
    if (timeLeftSeconds === null || timeLeftSeconds <= 0 || session?.status === "SUBMITTED") {
      return;
    }

    const timer = setInterval(() => {
      setTimeLeftSeconds((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeftSeconds, session?.status]);

  useEffect(() => {
    if (timeLeftSeconds === 0 && session && session.status !== "SUBMITTED" && !submitting) {
      void handleConfirmSubmit();
    }
  }, [timeLeftSeconds, session, submitting]);

  const handleSelectMCQ = async (itemId: string, optionKey: string) => {
    if (!session || session.status === "SUBMITTED") return;

    setMcqAnswers((prev) => ({ ...prev, [itemId]: optionKey }));

    try {
      const updated = await saveSessionAnswers(session.id, session.version, [
        {
          item_id: itemId,
          user_answer: { mcq_selected: optionKey, sa_text: null },
        },
      ]);
      setSession(updated);
    } catch {
    }
  };

  const handleBlurSA = async (itemId: string, text: string) => {
    if (!session || session.status === "SUBMITTED") return;

    try {
      const updated = await saveSessionAnswers(session.id, session.version, [
        {
          item_id: itemId,
          user_answer: { mcq_selected: null, sa_text: text },
        },
      ]);
      setSession(updated);
    } catch {
    }
  };

  const handleOpenSubmitConfirm = () => {
    if (!session || session.status === "SUBMITTED") return;
    setShowConfirmModal(true);
  };

  const handleConfirmSubmit = async () => {
    if (!session || submitting) return;
    setShowConfirmModal(false);
    setSubmitting(true);
    try {
      const result = await submitTheorySession(session.id, session.version);
      setSession(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Nộp bài thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  const scrollToQuestion = (seq: number) => {
    const el = document.getElementById(`question-card-${seq}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner text="Đang kết nối phòng thi bảo mật..." size={32} />
      </div>
    );
  }

  if (errorMsg || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="max-w-md w-full p-8 rounded-2xl bg-white border border-slate-200 shadow-xs text-center space-y-4">
          <h2 className="text-xl font-bold text-slate-800">Không thể vào phòng thi</h2>
          <p className="text-sm text-slate-500">{errorMsg || "Phiên thi không tồn tại hoặc đã bị hủy."}</p>
          <Link
            href="/danh-gia"
            className="inline-flex items-center justify-center w-full bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm h-10 px-4 rounded-xl transition-colors"
          >
            Rời khỏi phòng thi
          </Link>
        </div>
      </div>
    );
  }

  const isSubmitted = session.status === "SUBMITTED";
  const answeredCount =
    Object.keys(mcqAnswers).length +
    Object.values(saAnswers).filter((t) => t.trim().length > 0).length;
  const totalCount = session.items?.length || 0;

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-50 w-full bg-[#0A3268] text-white shadow-xs border-b border-blue-900">
        <div className="flex h-16 w-full items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Sheet open={paletteOpen} onOpenChange={setPaletteOpen}>
              <SheetTrigger className="lg:hidden flex items-center justify-center h-9 w-9 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20 transition-colors cursor-pointer">
                <Menu className="h-5 w-5" />
              </SheetTrigger>
              <SheetContent side="left" className="w-[300px] sm:w-[360px] p-6 bg-white overflow-y-auto">
                <SheetHeader className="text-left pb-4 border-b border-slate-100">
                  <SheetTitle className="text-base font-bold text-slate-900">
                    Mục lục câu hỏi
                  </SheetTitle>
                  <p className="text-xs text-slate-500">
                    Đã hoàn thành {answeredCount}/{totalCount} câu hỏi
                  </p>
                </SheetHeader>
                <div className="py-6 space-y-6">
                  <div className="grid grid-cols-5 gap-2">
                    {session?.items?.map((item) => {
                      const isAnswered =
                        item.type === "MCQ"
                          ? Boolean(mcqAnswers[item.item_id])
                          : Boolean(saAnswers[item.item_id]?.trim());

                      return (
                        <button
                          key={item.item_id}
                          type="button"
                          onClick={() => {
                            scrollToQuestion(item.question_seq);
                            setPaletteOpen(false);
                          }}
                          className={`h-10 w-full rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                            isAnswered
                              ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {item.question_seq}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-blue-600 inline-block" /> Đã làm
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-white border border-slate-300 inline-block" /> Chưa làm
                    </span>
                  </div>

                  {!isSubmitted && (
                    <Button
                      onClick={() => {
                        setPaletteOpen(false);
                        handleOpenSubmitConfirm();
                      }}
                      disabled={submitting}
                      className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-none cursor-pointer gap-2 mt-4"
                    >
                      Nộp bài thi
                    </Button>
                  )}
                </div>
              </SheetContent>
            </Sheet>

            <span className="text-xl font-bold tracking-tight hidden sm:inline">Lượng giá Lý thuyết</span>
            <span className="text-xs text-blue-200 border-l border-blue-800/80 pl-2.5 font-normal hidden md:inline">
              Khảo thí trắc nghiệm & Tự luận Y khoa
            </span>
          </div>

          <div className="flex items-center gap-4">
            {!isSubmitted && timeLeftSeconds !== null && (
              <div className="flex items-center gap-2 bg-white/10 px-3.5 py-1.5 rounded-xl border border-white/10">
                <Clock className="h-4 w-4 text-blue-200" />
                <span className="text-xs text-blue-100 hidden sm:inline">Còn lại:</span>
                <span className="text-sm font-mono font-bold text-white">
                  {formatTimer(timeLeftSeconds)}
                </span>
              </div>
            )}

            {isSubmitted ? (
              <Link
                href="/danh-gia"
                className="inline-flex items-center justify-center bg-white text-blue-900 hover:bg-slate-100 font-semibold text-xs h-9 px-4 rounded-xl shadow-none transition-colors"
              >
                <LogOut className="mr-1.5 h-3.5 w-3.5" />
                Rời phòng thi
              </Link>
            ) : (
              <Button
                onClick={handleOpenSubmitConfirm}
                disabled={submitting}
                className="bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs h-9 px-5 rounded-xl shadow-none cursor-pointer gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Đang nộp...
                  </>
                ) : (
                  "Nộp bài thi"
                )}
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-6">
            {isSubmitted && (
              <div className="p-5 border border-slate-300 bg-white space-y-3">
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <h3 className="text-slate-900 font-bold text-base">
                      Kết quả kiểm tra lý thuyết
                    </h3>
                    <p className="text-xs text-slate-500">
                      Điểm trắc nghiệm (MCQ) và đánh giá năng lực tự luận (SA)
                    </p>
                  </div>
                  <div className="text-right border border-slate-200 px-4 py-2 bg-slate-50">
                    <span className="text-xl font-bold text-slate-900">
                      {session.total_score !== null && session.total_score !== undefined
                        ? session.total_score
                        : session.mcq_score || 0}
                    </span>
                    <span className="text-xs text-slate-600"> / {session.total_max_score} điểm</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 border border-slate-200 bg-slate-50 flex items-center justify-between">
                    <span className="font-medium text-slate-700">Điểm trắc nghiệm (MCQ):</span>
                    <span className="font-bold text-slate-900">
                      {session.mcq_score ?? 0} / {session.mcq_max_score} đ
                    </span>
                  </div>
                  <div className="p-3 border border-slate-200 bg-slate-50 flex items-center justify-between">
                    <span className="font-medium text-slate-700">Câu hỏi tự luận (SA):</span>
                    <span className="font-bold text-slate-900">
                      {session.items?.filter((i) => i.type === "SA" && i.level).length || 0} câu đã chấm Level
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-6">
              {session.items?.map((item) => {
                const isMCQ = item.type === "MCQ";
                const isSA = item.type === "SA";
                const selectedKey = mcqAnswers[item.item_id];
                const saText = saAnswers[item.item_id] || "";

                return (
                  <div
                    key={item.item_id}
                    id={`question-card-${item.question_seq}`}
                    className="p-6 sm:p-8 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-5 transition-all"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md">
                          Câu hỏi {item.question_seq}
                        </span>
                        <span className="text-xs text-slate-400">
                          {isMCQ ? "Trắc nghiệm" : "Tự luận ngắn"}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {item.max_score} điểm
                      </span>
                    </div>

                    <p className="text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-wrap">
                      {item.stem}
                    </p>
                    {item.image_url && <ClinicalImages urls={[item.image_url]} alt="Hình ảnh câu hỏi" />}

                    {isMCQ && (
                      <div className="space-y-2.5 pt-2">
                        {item.options?.map((opt) => {
                          const isChecked = selectedKey === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              disabled={isSubmitted}
                              onClick={() => handleSelectMCQ(item.item_id, opt.key)}
                              className={`w-full flex items-center p-3.5 rounded-xl border text-left transition-all ${
                                isSubmitted ? "cursor-default" : "cursor-pointer"
                              } ${
                                isChecked
                                  ? "border-blue-600 bg-blue-50/70 text-blue-950 font-medium ring-1 ring-blue-600"
                                  : "border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700"
                              }`}
                            >
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold mr-3 border ${
                                  isChecked
                                    ? "bg-blue-600 text-white border-blue-600"
                                    : "bg-white text-slate-600 border-slate-300"
                                }`}
                              >
                                {opt.key}
                              </span>
                              <span className="text-sm leading-snug">{opt.text}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {isSA && (
                      <div className="space-y-2 pt-2">
                        <label className="text-xs font-medium text-slate-700 block">
                          Nhập câu trả lời tự luận:
                        </label>
                        <textarea
                          rows={4}
                          disabled={isSubmitted}
                          value={saText}
                          placeholder={isSubmitted ? "Chưa có câu trả lời" : "Gõ câu trả lời vào đây..."}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSaAnswers((prev) => ({ ...prev, [item.item_id]: val }));
                          }}
                          onBlur={(e) => handleBlurSA(item.item_id, e.target.value)}
                          className="w-full border border-slate-300 p-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-600 resize-y"
                        />

                        {isSubmitted && item.level && (
                          <div className="p-2.5 border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                            <span className="text-slate-600">Đánh giá mức độ năng lực:</span>
                            <span className="font-bold text-blue-900">Level {item.level}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-4 sticky top-24 space-y-5">
            <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h4 className="text-sm font-bold text-slate-900">Mục lục câu hỏi</h4>
                <span className="text-xs text-slate-600 font-medium">
                  {answeredCount}/{totalCount} đã làm
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {session.items?.map((item) => {
                  const isAnswered =
                    item.type === "MCQ"
                      ? Boolean(mcqAnswers[item.item_id])
                      : Boolean(saAnswers[item.item_id]?.trim());

                  return (
                    <button
                      key={item.item_id}
                      type="button"
                      onClick={() => scrollToQuestion(item.question_seq)}
                      className={`h-9 w-full rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                        isAnswered
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {item.question_seq}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-600 inline-block" /> Đã làm
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-white border border-slate-300 inline-block" /> Chưa làm
                </span>
              </div>

              {!isSubmitted && (
                <Button
                  onClick={handleOpenSubmitConfirm}
                  disabled={submitting}
                  className="w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-none cursor-pointer gap-2 mt-4"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Đang ghi nhận...
                    </>
                  ) : (
                    "Nộp bài thi kết thúc"
                  )}
                </Button>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs space-y-1">
              <p className="font-semibold text-slate-800">Quy chế phòng thi Y khoa</p>
              <p className="text-slate-500 leading-relaxed text-[11px]">
                Hệ thống tự động lưu từng câu trắc nghiệm & tự luận. Không đóng tab hoặc thoát tài khoản trong suốt quá trình làm bài.
              </p>
            </div>
          </div>
        </div>
      </div>

      <AlertDialog open={showConfirmModal} onOpenChange={setShowConfirmModal}>
        <AlertDialogContent className="w-[calc(100%-2rem)] sm:max-w-md rounded-2xl p-6 bg-white border border-slate-200">
          <AlertDialogHeader className="text-center sm:text-left space-y-2">
            <AlertDialogTitle className="text-base sm:text-lg font-bold text-slate-900">
              Xác nhận nộp bài thi
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Bạn đã hoàn thành <strong className="text-slate-900 font-bold">{answeredCount}/{totalCount}</strong> câu hỏi.
              {answeredCount < totalCount ? (
                <span className="block mt-2.5 text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-left">
                  Vẫn còn <strong>{totalCount - answeredCount}</strong> câu chưa có đáp án. Khi đã nộp, bạn sẽ không thể thay đổi câu trả lời.
                </span>
              ) : (
                <span className="block mt-2.5 text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-left">
                  Bạn đã trả lời đầy đủ tất cả các câu hỏi.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 flex flex-row items-center justify-end gap-3 bg-transparent p-0 border-t-0">
            <AlertDialogCancel
              disabled={submitting}
              className="flex-1 sm:flex-initial rounded-xl h-10 px-4 text-xs font-medium border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              Tiếp tục làm bài
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmSubmit}
              disabled={submitting}
              className="flex-1 sm:flex-initial rounded-xl h-10 px-5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shadow-none"
            >
              Xác nhận nộp bài
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
