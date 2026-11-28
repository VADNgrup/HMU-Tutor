"use client";

import { ClinicalImages } from "./ClinicalImages";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import {
  Clock,
  Send,
  Loader2,
  LogOut,
  Menu,
  FileText,
  User,
  Activity,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  Award,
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
import { useRouter } from "next/navigation";
import {
  fetchSessionDetail,
  fetchCBDCaseState,
  startCBDSession,
  submitCBDAnswer,
  submitCBDGenerateFeedback,
  submitCBDSelfAssessment,
  submitCBDActionPlan,
  submitCBDLearnerFeedback,
  saveCBDDraft,
  fetchSessionInteractions,
  fetchSessionResult,
  streamExecutionEvents,
} from "../services/mini-cex.api";
import {
  CBDCaseStateResponse,
  CAInteractionItem,
  CAResultResponse,
} from "../types/mini-cex.types";

export function CbdRoomContent({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [caseState, setCaseState] = useState<CBDCaseStateResponse | null>(null);
  const [interactions, setInteractions] = useState<CAInteractionItem[]>([]);
  const [result, setResult] = useState<CAResultResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number | null>(null);

  // Discussion state
  const [answerInput, setAnswerInput] = useState("");
  const [isExecuting, setIsExecuting] = useState(false);
  const [executingStep, setExecutingStep] = useState<string | null>(null);
  const [streamingContent, setStreamingContent] = useState("");

  // Self assessment state
  const [selfWell, setSelfWell] = useState("");
  const [selfImprove, setSelfImprove] = useState("");
  const [submittingSelf, setSubmittingSelf] = useState(false);

  // Action plan state
  const [submittingPlan, setSubmittingPlan] = useState(false);
  const [customPlan, setCustomPlan] = useState("");
  const [editingPlan, setEditingPlan] = useState(false);

  // Learner feedback
  const [learnerFeedbackText, setLearnerFeedbackText] = useState("");
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);

  const [activeTab, setActiveTab] = useState<"discussion" | "case_detail" | "evaluation">("discussion");
  const isStartingCbdRef = useRef(false);
  const draftRevisionRef = useRef<number>(0);
  const cleanupStreamRef = useRef<(() => void) | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [interactions, isExecuting, streamingContent]);

  const loadData = async () => {
    try {
      const currentSession = await fetchSessionDetail(sessionId);

      if (
        (currentSession.status === "DRAFT" ||
          (currentSession.phase === "PREPARATION" && currentSession.step === "READY")) &&
        !isStartingCbdRef.current
      ) {
        isStartingCbdRef.current = true;
        try {
          const clientReqId = `start_cbd_${Date.now()}`;
          const exec = await startCBDSession(sessionId, currentSession.version, clientReqId);
          await subscribeToExecution(exec.execution_id);
        } catch {
          //
        } finally {
          isStartingCbdRef.current = false;
        }
      }

      const state = await fetchCBDCaseState(sessionId);
      setCaseState(state);
      draftRevisionRef.current = state.session.draft_revision || 0;

      const [interRes, resData] = await Promise.allSettled([
        fetchSessionInteractions(sessionId),
        state.session.phase !== "PREPARATION" && state.session.phase !== "CASE_DISCUSSION"
          ? fetchSessionResult(sessionId)
          : Promise.reject(new Error("Not ready")),
      ]);

      if (interRes.status === "fulfilled") setInteractions(interRes.value.items || []);
      if (resData.status === "fulfilled") setResult(resData.value);

      if (state.session.phase === "SELF_ASSESSMENT" || state.session.phase === "FEEDBACK" || state.session.phase === "ACTION_PLAN" || state.session.phase === "COMPLETED") {
        setActiveTab("evaluation");
      }
    } catch {
      //
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      if (cleanupStreamRef.current) cleanupStreamRef.current();
    };
  }, [sessionId]);

  useEffect(() => {
    if (!caseState?.session?.phase_expires_at) {
      setTimeLeftSeconds(null);
      return;
    }

    const calcRemaining = () => {
      const expiresAt = new Date(caseState.session.phase_expires_at!).getTime();
      return Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
    };

    setTimeLeftSeconds(calcRemaining());

    let refreshing = false;
    let lastRefresh = 0;
    const timer = setInterval(() => {
      const rem = calcRemaining();
      setTimeLeftSeconds(rem);
      if (rem <= 0 && !refreshing && Date.now() - lastRefresh >= 2000) {
        refreshing = true;
        lastRefresh = Date.now();
        void loadData().finally(() => { refreshing = false; });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [caseState?.session?.phase_expires_at]);

  const formatTimer = (seconds: number | null) => {
    if (seconds === null) return null;
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const subscribeToExecution = (executionId: string): Promise<void> => {
    return new Promise((resolve) => {
      setIsExecuting(true);
      setStreamingContent("");
      setExecutingStep("Hệ thống AI đang phân tích và xử lý câu trả lời...");
      let accumulatedStream = "";

      if (cleanupStreamRef.current) {
        cleanupStreamRef.current();
      }

      const closeStream = streamExecutionEvents(executionId, {
        onEvent: (event) => {
          if (event.content) {
            accumulatedStream += event.content;
            setStreamingContent((prev) => prev + event.content);
          }
          if (event.step) {
            setExecutingStep(event.step);
          }
        },
        onDone: async () => {
          setIsExecuting(false);
          setExecutingStep(null);
          setStreamingContent("");
          try {
            const [st, inter] = await Promise.allSettled([
              fetchCBDCaseState(sessionId),
              fetchSessionInteractions(sessionId),
            ]);
            if (st.status === "fulfilled") {
              setCaseState(st.value);
              if (
                st.value.session.phase === "SELF_ASSESSMENT" ||
                st.value.session.phase === "FEEDBACK" ||
                st.value.session.phase === "ACTION_PLAN" ||
                st.value.session.phase === "COMPLETED"
              ) {
                setActiveTab("evaluation");
                fetchSessionResult(sessionId)
                  .then((res) => setResult(res))
                  .catch(() => {});
              }
            }
            if (inter.status === "fulfilled") setInteractions(inter.value.items || []);
          } catch {
            //
          }
          resolve();
        },
        onError: () => {
          setIsExecuting(false);
          setExecutingStep(null);
          resolve();
        },
      });

      cleanupStreamRef.current = closeStream;
    });
  };

  const handleSendAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answerInput.trim() || isExecuting || !caseState || !caseState.question) return;
    const content = answerInput.trim();
    const qCode = caseState.question.code;
    setAnswerInput("");

    try {
      const clientReqId = `ans_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const exec = await submitCBDAnswer(sessionId, {
        question_code: qCode,
        content,
        expected_version: caseState.session.version,
        client_request_id: clientReqId,
      });
      await subscribeToExecution(exec.execution_id);
    } catch {
      //
    }
  };

  const handleTriggerFeedback = async () => {
    if (!caseState || isExecuting) return;
    try {
      const clientReqId = `fb_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const exec = await submitCBDGenerateFeedback(sessionId, caseState.session.version, clientReqId);
      await subscribeToExecution(exec.execution_id);
      setActiveTab("evaluation");
    } catch {
      //
    }
  };

  const handleSubmitSelfAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseState || (!selfWell.trim() && !selfImprove.trim())) return;
    setSubmittingSelf(true);
    try {
      await submitCBDSelfAssessment(sessionId, {
        performed_well: selfWell.trim() || undefined,
        needs_improvement: selfImprove.trim() || undefined,
        expected_version: result?.version || 1,
        session_expected_version: caseState.session.version,
      });
      await loadData();
    } catch {
      //
    } finally {
      setSubmittingSelf(false);
    }
  };

  const handleAcceptActionPlan = async (accepted: boolean) => {
    if (!caseState || submittingPlan) return;
    setSubmittingPlan(true);
    try {
      const clientReqId = `plan_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      await submitCBDActionPlan(sessionId, {
        accepted,
        client_request_id: clientReqId,
        revised_action_plan: accepted ? null : customPlan.trim() || null,
        expected_version: caseState.session.version,
        result_expected_version: result?.version,
      });
      await loadData();
    } catch {
      //
    } finally {
      setSubmittingPlan(false);
    }
  };

  const handleSubmitLearnerFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!learnerFeedbackText.trim() || submittingFeedback || !result?.version) return;
    setSubmittingFeedback(true);
    try {
      const updatedRes = await submitCBDLearnerFeedback(sessionId, {
        comment: learnerFeedbackText.trim(),
        expected_version: result.version,
      });
      setResult(updatedRes);
      setFeedbackSuccess(true);
    } catch {
      //
    } finally {
      setSubmittingFeedback(false);
    }
  };

  if (loading || !caseState) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner size={36} />
      </div>
    );
  }

  const { session, case: caseData, question } = caseState;
  const isDiscussionPhase = session.phase === "CASE_DISCUSSION";
  const isSelfPhase = session.phase === "SELF_ASSESSMENT";
  const isFeedbackPhase = session.phase === "FEEDBACK";
  const isActionPlanPhase = session.phase === "ACTION_PLAN";
  const isCompleted = session.phase === "COMPLETED";

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full bg-[#0A3268] text-white shadow-xs border-b border-blue-900">
        <div className="flex h-16 w-full items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Sheet open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
              <SheetTrigger className="lg:hidden flex items-center justify-center h-9 w-9 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20 transition-colors cursor-pointer">
                <Menu className="h-5 w-5" />
              </SheetTrigger>
              <SheetContent side="left" className="w-[300px] sm:w-[340px] p-6 bg-white overflow-y-auto">
                <SheetHeader className="text-left pb-4 border-b border-slate-100">
                  <SheetTitle className="text-base font-bold text-slate-900">
                    Chi tiết ca bệnh CBD
                  </SheetTitle>
                </SheetHeader>
                <div className="py-4 space-y-4 text-xs">
                  <div>
                    <h5 className="font-bold text-slate-800">Bệnh nhân</h5>
                    <p className="text-slate-600 mt-1">{caseData.patient_info.display_name} - {caseData.patient_info.age} tuổi ({caseData.patient_info.sex})</p>
                    <p className="text-slate-500 mt-0.5">{caseData.patient_info.general_description}</p>
                  </div>
                  <div>
                    <h5 className="font-bold text-slate-800">Lý do vào viện</h5>
                    <p className="text-slate-600 mt-1">{caseData.hpi.chief_complaint}</p>
                  </div>
                </div>
              </SheetContent>
            </Sheet>

            <div>
              <span className="font-bold text-sm sm:text-base tracking-tight text-white block">
                Case-Based Discussion (CBD)
              </span>
              <p className="text-[11px] text-blue-200 hidden sm:block">
                Lượng giá lập luận lâm sàng &amp; biện luận quyết định y khoa
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {timeLeftSeconds !== null && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 text-white border border-white/20 text-xs font-mono font-medium">
                <Clock className="h-3.5 w-3.5 text-blue-200" />
                <span>{timeLeftSeconds === 0 ? "Hết giờ — đang xử lý…" : formatTimer(timeLeftSeconds)}</span>
              </div>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowExitConfirm(true)}
              className="h-9 px-3 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 rounded-xl cursor-pointer gap-1.5"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Rời phiên</span>
            </Button>
          </div>
        </div>
      </header>

      <AlertDialog open={showExitConfirm} onOpenChange={setShowExitConfirm}>
        <AlertDialogContent className="w-[calc(100%-2rem)] sm:max-w-md rounded-2xl p-6 bg-white border border-slate-200">
          <AlertDialogHeader className="text-center sm:text-left space-y-2">
            <AlertDialogTitle className="text-base sm:text-lg font-bold text-slate-900">
              Xác nhận rời khỏi phiên thảo luận
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Bạn có chắc chắn muốn rời khỏi ca thảo luận lâm sàng này? Tiến trình và các câu trả lời của bạn đã được hệ thống lưu lại.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 flex flex-row items-center justify-end gap-3 bg-transparent p-0 border-t-0">
            <AlertDialogCancel
              onClick={() => setShowExitConfirm(false)}
              className="mt-0 h-9 px-4 rounded-xl text-xs font-medium border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Ở lại tiếp tục
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => router.push("/danh-gia")}
              className="h-9 px-4 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
            >
              Xác nhận rời
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Main Container */}
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Side: Case Info & Status */}
          <div className="lg:col-span-4 space-y-5">
            {/* Patient card */}
            <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">{caseData.patient_info.display_name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{caseData.patient_info.age} tuổi • {caseData.patient_info.sex} • {caseData.patient_info.occupation || "Nghề tự do"}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-4 text-xs sm:text-sm">
                <div>
                  <span className="font-semibold text-slate-700 block mb-1">Lý do vào viện (Chief Complaint):</span>
                  <p className="text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed font-medium">
                    {caseData.hpi.chief_complaint || "Chưa ghi nhận"}
                  </p>
                </div>
                <div>
                  <span className="font-semibold text-slate-700 block mb-1">Bệnh sử tóm tắt (HPI):</span>
                  <p className="text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 leading-relaxed whitespace-pre-wrap">
                    {caseData.hpi.present_illness || "Chưa có mô tả chi tiết."}
                  </p>
                </div>
              </div>
            </div>

            {/* CBD progress card */}
            <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4 text-xs sm:text-sm">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-900 text-sm sm:text-base">Tiến trình CBD</h4>
                {question ? (
                  <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-xs px-2.5 py-0.5 font-bold">
                    Câu hỏi {question.index + 1}{question.total !== null && ` / ${question.total}`}
                  </Badge>
                ) : (
                  <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs px-2.5 py-0.5 font-bold">
                    Đã hoàn thành câu hỏi
                  </Badge>
                )}
              </div>

              {isDiscussionPhase && !question && (
                <div className="pt-2">
                  <Button
                    onClick={handleTriggerFeedback}
                    disabled={isExecuting}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs h-10 rounded-xl cursor-pointer"
                  >
                    Tổng kết & Tạo phản hồi giảng viên
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Right Side: Interactive Room Tabs */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-white p-2 rounded-2xl shadow-xs overflow-x-auto">
              <button
                onClick={() => setActiveTab("discussion")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "discussion"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <HelpCircle className="h-4 w-4" />
                Biện luận ca bệnh (Discussion)
              </button>

              <button
                onClick={() => setActiveTab("case_detail")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "case_detail"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <FileText className="h-4 w-4" />
                Hồ sơ lâm sàng chi tiết
              </button>

              {(session.phase === "SELF_ASSESSMENT" ||
                session.phase === "FEEDBACK" ||
                session.phase === "ACTION_PLAN" ||
                session.phase === "COMPLETED") && (
                <button
                  onClick={() => setActiveTab("evaluation")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === "evaluation"
                      ? "bg-[#0A3268] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Award className="h-4 w-4" />
                  Đánh giá & Phản hồi
                </button>
              )}
            </div>

            {/* TAB 1: DISCUSSION */}
            {activeTab === "discussion" && (
              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs flex flex-col h-[calc(100vh-140px)] min-h-[580px] max-h-[820px] overflow-hidden">
                {/* Header: Question / Complete prompt */}
                <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/60 shrink-0">
                  {question ? (
                    <div className="p-4 rounded-xl bg-blue-50/80 border border-blue-200/90 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-blue-900">
                          {question.total === null ? "Câu hỏi hiện tại" : "Câu hỏi thảo luận"} #{question.index + 1}
                        </span>
                        <span className="text-xs font-semibold text-blue-700 bg-blue-100 px-2.5 py-0.5 rounded-md">
                          Độ khó: {question.difficulty_level}
                        </span>
                      </div>
                      <p className="text-sm sm:text-base font-bold text-slate-900 leading-relaxed whitespace-pre-wrap">
                        {question.prompt}
                      </p>
                    </div>
                  ) : (
                    <div className="p-4 text-center rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                      <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto" />
                      <h4 className="text-sm font-bold text-slate-900">Đã trả lời hết tất cả câu hỏi thảo luận</h4>
                      <p className="text-xs text-slate-600">
                        Nhấn nút bên dưới để xem kết quả đánh giá năng lực và nhận phản hồi của giảng viên.
                      </p>
                      <div className="pt-1">
                        <Button
                          onClick={handleTriggerFeedback}
                          disabled={isExecuting}
                          className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs h-9 px-4 rounded-xl cursor-pointer"
                        >
                          {isExecuting ? "Đang xử lý..." : "Tổng kết & Đánh giá ngay"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Body: Messages Stream & History */}
                <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-3.5">
                  {interactions.length === 0 && !isExecuting && (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400 italic">
                      Chưa có trao đổi nào trong phiên thảo luận.
                    </div>
                  )}

                  {interactions.map((it) => {
                    const isLearner = it.actor === "LEARNER" || it.source_type === "LEARNER";
                    const contentStr =
                      typeof it.content === "string"
                        ? it.content
                        : JSON.stringify(it.content || "");

                    return (
                      <div
                        key={it.id}
                        className={`p-3.5 rounded-xl border text-sm leading-relaxed ${
                          isLearner
                            ? "bg-blue-50/80 border-blue-200 ml-6 sm:ml-16 text-blue-950"
                            : "bg-white border-slate-200 mr-6 sm:mr-16 text-slate-800 shadow-2xs"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
                          <span className={isLearner ? "text-blue-700 font-bold" : "text-slate-700 font-bold"}>
                            {isLearner ? "Bác sĩ (Học viên)" : "AI Assessor (Giảng viên)"}
                          </span>
                          <span>{it.interaction_type}</span>
                        </div>
                        <p className="whitespace-pre-wrap">{contentStr}</p>
                      </div>
                    );
                  })}

                  {/* Streaming indicator */}
                  {isExecuting && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 mr-6 sm:mr-16">
                      <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{executingStep || "AI đang phân tích câu trả lời..."}</span>
                      </div>
                      {streamingContent && (
                        <div className="text-xs text-slate-700 leading-relaxed font-mono bg-white p-2.5 rounded-lg border border-slate-100">
                          {streamingContent}
                        </div>
                      )}
                    </div>
                  )}

                  <div ref={chatBottomRef} />
                </div>

                {/* Footer: Input Form */}
                {isDiscussionPhase && question && (
                  <form onSubmit={handleSendAnswer} className="p-3.5 sm:p-4 border-t border-slate-200 bg-white shrink-0">
                    <div className="flex items-end gap-2.5">
                      <textarea
                        rows={3}
                        value={answerInput}
                        onChange={(e) => setAnswerInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            if (answerInput.trim() && !isExecuting) {
                              handleSendAnswer(e);
                            }
                          }
                        }}
                        placeholder="Nhập câu trả lời biện luận (Enter để gửi, Shift+Enter xuống dòng)..."
                        className="flex-1 rounded-xl border border-slate-200 p-3 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none resize-none"
                      />
                      <Button
                        type="submit"
                        disabled={!answerInput.trim() || isExecuting}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm h-11 px-5 rounded-xl shadow-none cursor-pointer gap-1.5 shrink-0"
                      >
                        <Send className="h-4 w-4" />
                        <span>Gửi</span>
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* TAB 2: CLINICAL RECORD DETAILS */}
            {activeTab === "case_detail" && (() => {
              const objFinding = caseData.clinical_examination?.objective_finding;
              const vitalSigns = objFinding?.vital_signs?.measurements || [];
              const physicalExams = objFinding?.physical_examination || [];
              const investigations = objFinding?.investigations || [];

              return (
                <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-6">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center justify-between">
                      <span>Khám lâm sàng &amp; Cận lâm sàng chi tiết</span>
                      <Badge variant="outline" className="text-slate-500 text-xs">
                        Hồ sơ bệnh án
                      </Badge>
                    </h3>
                  </div>

                  {/* 1. Dấu hiệu sinh tồn */}
                  <div className="space-y-3">
                    <h5 className="font-bold text-slate-800 text-xs flex items-center gap-1.5 uppercase tracking-wide">
                      <Activity className="h-4 w-4 text-rose-600" />
                      Dấu hiệu sinh tồn (Vital Signs)
                    </h5>

                    {vitalSigns.length === 0 ? (
                      <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl">Không có dữ liệu sinh tồn.</p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                        {vitalSigns.map((v: any, idx: number) => (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border text-xs space-y-1 ${
                              v.critical
                                ? "bg-rose-50/70 border-rose-200 text-rose-950"
                                : "bg-slate-50/80 border-slate-200 text-slate-800"
                            }`}
                          >
                            <span className="text-[11px] font-semibold text-slate-500 block truncate">{v.name}</span>
                            <div className="flex items-baseline gap-1">
                              <span className={`text-base font-bold ${v.critical ? "text-rose-700" : "text-slate-900"}`}>
                                {v.value}
                              </span>
                              {v.unit && <span className="text-[11px] text-slate-500">{v.unit}</span>}
                            </div>
                            {v.context && <p className="text-[10px] text-slate-400 line-clamp-1">{v.context}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 2. Khám thực thể */}
                  <div className="space-y-3">
                    <h5 className="font-bold text-slate-800 text-xs flex items-center gap-1.5 uppercase tracking-wide">
                      <User className="h-4 w-4 text-blue-600" />
                      Khám thực thể (Physical Findings)
                    </h5>

                    {physicalExams.length === 0 ? (
                      <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl">Chưa có kết quả khám cơ quan.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {physicalExams.map((exam: any, idx: number) => (
                          <div
                            key={idx}
                            className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                              exam.critical
                                ? "bg-amber-50/60 border-amber-200"
                                : "bg-slate-50/60 border-slate-200"
                            }`}
                          >
                            <div className="flex items-center justify-between pb-1 border-b border-slate-100/60 mb-1.5">
                              <span className="font-bold text-slate-900">{exam.examination}</span>
                              <Badge className="bg-slate-100 text-slate-700 text-[10px] border-slate-200">
                                {exam.system}
                              </Badge>
                            </div>
                            <p className="text-slate-700">
                              <strong className="text-slate-900 font-semibold">Kết quả: </strong>
                              {exam.finding}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 3. Cận lâm sàng */}
                  <div className="space-y-3">
                    <h5 className="font-bold text-slate-800 text-xs flex items-center gap-1.5 uppercase tracking-wide">
                      <FileText className="h-4 w-4 text-emerald-600" />
                      Cận lâm sàng đã có (Investigations)
                    </h5>

                    {investigations.length === 0 ? (
                      <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-xl">Không có kết quả xét nghiệm.</p>
                    ) : (
                      <div className="space-y-3">
                        {investigations.map((inv: any, idx: number) => (
                          <div
                            key={idx}
                            className="p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all space-y-2 shadow-2xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900 text-xs sm:text-sm">{inv.name}</span>
                              <Badge className="bg-emerald-50 text-emerald-800 border-emerald-200 text-[10px]">
                                {inv.action_code || "XÉT NGHIỆM"}
                              </Badge>
                            </div>

                            <div className="p-3 bg-slate-50/80 rounded-lg border border-slate-100 text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                              <strong className="text-slate-900 font-semibold block mb-0.5">Kết quả:</strong>
                              {inv.result}
                            </div>

                            <ClinicalImages urls={inv.image_url ? [inv.image_url] : []} />
                            {inv.interpretation && (
                              <div className="p-2.5 bg-blue-50/60 rounded-lg border border-blue-100 text-[11px] text-blue-900 leading-relaxed">
                                <strong className="font-semibold text-blue-950 block mb-0.5">Biện luận gợi ý:</strong>
                                {inv.interpretation}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* TAB 3: EVALUATION */}
            {activeTab === "evaluation" && (
              <div className="space-y-6">
                {!result?.feedback && !isSelfPhase && !isFeedbackPhase && !isActionPlanPhase && !isCompleted && (
                  <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-6">
                    <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
                      <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                        <Award className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-slate-900">
                          Form kết quả CBD
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                          Phương pháp Case-Based Discussion (CBD) đánh giá khả năng biện luận lâm sàng, lập luận chẩn đoán, lựa chọn thăm dò và thái độ chuyên nghiệp theo 4 mức độ năng lực chuẩn Bộ Y tế &amp; HMU.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl border border-rose-100 bg-rose-50/50 space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-rose-600 text-white text-[11px] px-2 py-0.2">Cấp độ 1</Badge>
                          <span className="text-xs font-bold text-slate-800">Chưa đạt chuẩn (Dưới kỳ vọng)</span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          Biện luận thiếu hệ thống, bỏ sót dấu hiệu cảnh báo nguy kịch, đề xuất xét nghiệm chưa phù hợp hoặc thiếu an toàn.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl border border-amber-100 bg-amber-50/50 space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-amber-600 text-white text-[11px] px-2 py-0.2">Cấp độ 2</Badge>
                          <span className="text-xs font-bold text-slate-800">Cần giám sát chặt chẽ</span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          Nắm được kiến thức cơ bản nhưng cần hướng dẫn và nhắc nhở thường xuyên trong việc liên kết dữ kiện cận lâm sàng và xử trí.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl border border-blue-100 bg-blue-50/50 space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-blue-600 text-white text-[11px] px-2 py-0.2">Cấp độ 3</Badge>
                          <span className="text-xs font-bold text-slate-800">Đạt chuẩn độc lập (Kỳ vọng BSNT)</span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          Biện luận lâm sàng vững vàng, ra quyết định phù hợp dựa trên bằng chứng, tự chủ xử lý các tình huống phức tạp của ca bệnh.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl border border-emerald-100 bg-emerald-50/50 space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-emerald-600 text-white text-[11px] px-2 py-0.2">Cấp độ 4</Badge>
                          <span className="text-xs font-bold text-slate-800">Vượt chuẩn / Thành thạo xuất sắc</span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          Khả năng tổng hợp dữ liệu xuất sắc, biện luận đa chiều, giao tiếp và tư vấn người bệnh thấu đáo, có thể hướng dẫn học viên khác.
                        </p>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Quy trình lượng giá buổi thảo luận
                      </h5>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <span className="font-bold text-blue-700 block mb-0.5">Bước 1: Thảo luận</span>
                          <span className="text-slate-600 text-[11px]">Trả lời các câu hỏi biện luận ca bệnh</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <span className="font-bold text-slate-700 block mb-0.5">Bước 2: Tự lượng giá</span>
                          <span className="text-slate-600 text-[11px]">Học viên tự đánh giá điểm tốt &amp; điểm cải thiện</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <span className="font-bold text-slate-700 block mb-0.5">Bước 3: Nhận phản hồi</span>
                          <span className="text-slate-600 text-[11px]">Form biểu đạt kết quả đánh giá năng lực</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <span className="font-bold text-slate-700 block mb-0.5">Bước 4: Action Plan</span>
                          <span className="text-slate-600 text-[11px]">Thống nhất kế hoạch hành động cải thiện</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <p className="text-xs text-slate-500 italic">
                        Form CBD và nhận xét của giảng viên sẽ hiển thị tại đây sau khi hoàn tất các câu hỏi thảo luận.
                      </p>
                      <Button
                        onClick={() => setActiveTab("discussion")}
                        className="bg-[#0A3268] hover:bg-[#082852] text-white text-xs font-semibold h-9 px-4 rounded-xl cursor-pointer"
                      >
                        Quay lại Biện luận ca bệnh
                      </Button>
                    </div>
                  </div>
                )}

                {/* 1. Self Assessment */}
                {(isSelfPhase || result?.learner_self_assessment) && (
                  <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
                    <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                      <Sparkles className="h-5 w-5 text-blue-600" />
                      <h4 className="text-sm font-bold text-slate-900">Tự lượng giá của học viên (Self-Assessment)</h4>
                    </div>

                    {isSelfPhase ? (
                      <form onSubmit={handleSubmitSelfAssessment} className="space-y-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700">Điểm đã thực hiện tốt trong phần thảo luận:</label>
                          <textarea
                            rows={3}
                            value={selfWell}
                            onChange={(e) => setSelfWell(e.target.value)}
                            placeholder="Ví dụ: Nhận diện đúng hội chứng suy hô hấp và chỉ định cận lâm sàng trọng tâm..."
                            className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700">Điểm cần cải thiện thêm:</label>
                          <textarea
                            rows={3}
                            value={selfImprove}
                            onChange={(e) => setSelfImprove(e.target.value)}
                            placeholder="Ví dụ: Chưa phân tích sâu chẩn đoán phân biệt..."
                            className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div className="flex justify-end">
                          <Button
                            type="submit"
                            disabled={submittingSelf || (!selfWell.trim() && !selfImprove.trim())}
                            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs h-10 px-5 rounded-xl cursor-pointer"
                          >
                            {submittingSelf ? "Đang gửi..." : "Xác nhận tự lượng giá"}
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                          <span className="font-bold text-slate-700 block mb-1">Điểm tốt:</span>
                          <p className="text-slate-600">{result?.learner_self_assessment?.performed_well || "Không có"}</p>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                          <span className="font-bold text-slate-700 block mb-1">Cần cải thiện:</span>
                          <p className="text-slate-600">{result?.learner_self_assessment?.needs_improvement || "Không có"}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 2. Assessor Feedback */}
                {result?.feedback && (
                  <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
                    <h4 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                      Nhận xét của Giảng viên / AI Assessor
                    </h4>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                      {result.feedback.overall_comment}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                        <h5 className="font-bold text-emerald-800 mb-1">Điểm mạnh:</h5>
                        <ul className="list-disc list-inside space-y-0.5 text-emerald-900">
                          {result.feedback.strengths?.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl">
                        <h5 className="font-bold text-amber-800 mb-1">Cần khắc phục:</h5>
                        <ul className="list-disc list-inside space-y-0.5 text-amber-900">
                          {result.feedback.areas_for_improvement?.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. CBD output form */}
                {result?.cbd_form && result.cbd_form.sections.length > 0 && (
                  <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h4 className="text-sm font-bold text-slate-900">
                        Form kết quả CBD
                      </h4>
                      <span className="text-xs text-slate-400">
                        {result.cbd_form.sections.length} mục
                      </span>
                    </div>

                    <div className="space-y-3">
                      {result.cbd_form.sections.map((c) => (
                        <div
                          key={c.code}
                          className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-800">{c.label}</span>
                            <div className="flex items-center gap-2">
                              {c.level ? (
                                <Badge className="bg-blue-600 text-white font-bold text-xs px-2.5 py-0.5">
                                  {result.cbd_form?.ratings.find(r => r.level === c.level)?.label || `Level ${c.level}`}
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-slate-400 text-xs">
                                  {c.status}
                                </Badge>
                              )}
                            </div>
                          </div>
                          {c.comment && (
                            <p className="text-xs text-slate-600 italic">
                              &ldquo;{c.comment}&rdquo;
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. Action Plan */}
                {(isActionPlanPhase || result?.action_plan) && (
                  <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
                    <h4 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                      Kế hoạch hành động cải thiện (Action Plan)
                    </h4>
                    <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                      {result?.action_plan || "Chưa khởi tạo kế hoạch hành động."}
                    </p>

                    {isActionPlanPhase && (
                      <div className="space-y-3 pt-2">
                        {editingPlan ? (
                          <div className="space-y-2">
                            <textarea
                              rows={3}
                              value={customPlan}
                              onChange={(e) => setCustomPlan(e.target.value)}
                              placeholder="Nhập nội dung kế hoạch điều chỉnh..."
                              className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800"
                            />
                            <div className="flex justify-end gap-2">
                              <Button
                                variant="outline"
                                onClick={() => setEditingPlan(false)}
                                className="h-9 px-4 text-xs font-semibold rounded-xl"
                              >
                                Hủy
                              </Button>
                              <Button
                                onClick={() => handleAcceptActionPlan(false)}
                                disabled={submittingPlan || !customPlan.trim()}
                                className="bg-blue-600 hover:bg-blue-700 text-white h-9 px-4 text-xs font-semibold rounded-xl cursor-pointer"
                              >
                                {submittingPlan ? "Đang lưu..." : "Lưu kế hoạch chỉnh sửa"}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-3">
                            <Button
                              variant="outline"
                              onClick={() => {
                                setCustomPlan(result?.action_plan || "");
                                setEditingPlan(true);
                              }}
                              className="h-10 px-4 text-xs font-semibold rounded-xl border-slate-200 cursor-pointer"
                            >
                              Chỉnh sửa kế hoạch
                            </Button>
                            <Button
                              onClick={() => handleAcceptActionPlan(true)}
                              disabled={submittingPlan}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white h-10 px-5 text-xs font-semibold rounded-xl shadow-none cursor-pointer"
                            >
                              {submittingPlan ? "Đang ghi nhận..." : "Đồng thuận & Hoàn thành ca"}
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 5. Learner Feedback (Post-completion) */}
                {isCompleted && (
                  <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-4">
                    <h4 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                      Phản hồi của học viên về buổi thảo luận (Learner Feedback)
                    </h4>
                    {result?.learnerfeedback ? (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                        <span className="font-semibold text-slate-800">Ý kiến đóng góp:</span>
                        <p>{result.learnerfeedback.comment}</p>
                      </div>
                    ) : feedbackSuccess ? (
                      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                        Cảm ơn bạn đã đóng góp ý kiến phản hồi cho buổi thảo luận!
                      </div>
                    ) : (
                      <form onSubmit={handleSubmitLearnerFeedback} className="space-y-3">
                        <textarea
                          rows={3}
                          value={learnerFeedbackText}
                          onChange={(e) => setLearnerFeedbackText(e.target.value)}
                          placeholder="Chia sẻ nhận xét hoặc phản hồi của bạn về chất lượng buổi thảo luận và giảng viên..."
                          className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 focus:border-blue-600 focus:outline-none"
                        />
                        <div className="flex justify-end">
                          <Button
                            type="submit"
                            disabled={!learnerFeedbackText.trim() || submittingFeedback || !result?.version}
                            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs h-9 px-5 rounded-xl cursor-pointer"
                          >
                            {submittingFeedback ? "Đang gửi..." : "Gửi ý kiến phản hồi"}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
