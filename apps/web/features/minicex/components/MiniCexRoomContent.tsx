"use client";

import { ClinicalImages } from "./ClinicalImages";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  fetchSessionDetail,
  fetchSessionInteractions,
  fetchMedicalRecordDetail,
  fetchSessionResult,
  startEncounter,
  sendPatientMessage,
  submitPhysicalExam,
  requestInvestigation,
  submitCasePresentation,
  finishEncounter,
  submitSelfAssessment,
  generateFeedback,
  submitActionPlan,
  submitLearnerFeedback,
  saveMiniCexDraft,
  streamExecutionEvents,
} from "../services/mini-cex.api";
import {
  CASessionDetailResponse,
  CAInteractionItem,
  MedicalRecordItem,
  CAResultResponse,
} from "../types/mini-cex.types";
import { Spinner } from "@/components/common/Spinner";
import { Button } from "@/components/ui/button";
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
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  LogOut,
  Send,
  User,
  Activity,
  FileText,
  Search,
  CheckCircle2,
  Menu,
  Stethoscope,
  ChevronRight,
  Loader2,
  MessageSquare,
  Award,
  Sparkles,
  Clock,
} from "lucide-react";

export function MiniCexRoomContent({ sessionId }: { sessionId: string }) {
  const router = useRouter();

  const [session, setSession] = useState<CASessionDetailResponse | null>(null);
  const [record, setRecord] = useState<MedicalRecordItem | null>(null);
  const [interactions, setInteractions] = useState<CAInteractionItem[]>([]);
  const [result, setResult] = useState<CAResultResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<
    "history" | "exam" | "investigation" | "presentation" | "evaluation"
  >("history");

  const [chatInput, setChatInput] = useState("");
  const [examInput, setExamInput] = useState("");
  const [investigationInput, setInvestigationInput] = useState("");
  const [presentationInput, setPresentationInput] = useState("");

  const [isExecuting, setIsExecuting] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [executingStep, setExecutingStep] = useState("");

  const [finishing, setFinishing] = useState(false);
  const [showFinishConfirm, setShowFinishConfirm] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [selfWell, setSelfWell] = useState("");
  const [selfImprove, setSelfImprove] = useState("");
  const [submittingSelf, setSubmittingSelf] = useState(false);

  const [learnerFeedbackComment, setLearnerFeedbackComment] = useState("");
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const [handlingActionPlan, setHandlingActionPlan] = useState(false);
  const [revisedPlanText, setRevisedPlanText] = useState("");
  const [showRevisePlanInput, setShowRevisePlanInput] = useState(false);

  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const cleanupStreamRef = useRef<(() => void) | null>(null);

  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number | null>(null);
  const draftRevisionRef = useRef<number>(0);
  const isStartingEncounterRef = useRef(false);

  const loadData = async () => {
    try {
      const s = await fetchSessionDetail(sessionId);
      setSession(s);
      draftRevisionRef.current = s.draft_revision || 0;

      if (s.drafts) {
        if (s.drafts.case_presentation?.content) {
          setPresentationInput(s.drafts.case_presentation.content);
        }
        if (s.drafts.self_assessment) {
          if (s.drafts.self_assessment.performed_well) {
            setSelfWell(s.drafts.self_assessment.performed_well);
          }
          if (s.drafts.self_assessment.needs_improvement) {
            setSelfImprove(s.drafts.self_assessment.needs_improvement);
          }
        }
      }

      const [recData, interData, resData] = await Promise.allSettled([
        fetchMedicalRecordDetail(s.medical_record_id),
        fetchSessionInteractions(sessionId),
        s.phase !== "PREPARATION" && s.phase !== "CLINICAL_ENCOUNTER"
          ? fetchSessionResult(sessionId)
          : Promise.reject(new Error("Not ready")),
      ]);

      if (recData.status === "fulfilled") setRecord(recData.value);
      if (interData.status === "fulfilled") setInteractions(interData.value.items || []);
      if (resData.status === "fulfilled") setResult(resData.value);

      if (s.phase === "PREPARATION" && s.step === "READY" && !isStartingEncounterRef.current) {
        isStartingEncounterRef.current = true;
        try {
          const clientReqId = `start_${Date.now()}`;
          const exec = await startEncounter(sessionId, s.version, clientReqId);
          await subscribeToExecution(exec.execution_id);
          const activeSession = await fetchSessionDetail(sessionId);
          setSession(activeSession);
        } catch {
          //
        } finally {
          isStartingEncounterRef.current = false;
        }
      }

      if (
        s.phase === "CASE_PRESENTATION" ||
        s.phase === "SELF_ASSESSMENT" ||
        s.phase === "FEEDBACK" ||
        s.phase === "ACTION_PLAN" ||
        s.phase === "COMPLETED"
      ) {
        if (["history", "exam", "investigation"].includes(activeTab) ||
            (activeTab === "presentation" && s.phase !== "CASE_PRESENTATION")) {
          setActiveTab(s.phase === "CASE_PRESENTATION" ? "presentation" : "evaluation");
        }
      }
    } catch {
      //
    } finally {
      setLoading(false);
    }
  };

  const subscribeToExecution = (executionId: string): Promise<void> => {
    return new Promise((resolve) => {
      setIsExecuting(true);
      setStreamingContent("");
      setExecutingStep("Đang khởi tạo phản hồi...");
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
          const finalStreaming = accumulatedStream.trim();
          if (finalStreaming) {
            setInteractions((prev) => [
              ...prev,
              {
                id: `ai_${Date.now()}`,
                session_id: sessionId,
                sequence_number: prev.length + 1,
                phase: "CLINICAL_ENCOUNTER",
                actor: "PATIENT",
                source_type: "AI_PATIENT",
                interaction_type: "PATIENT_MESSAGE",
                content: finalStreaming,
                created_at: new Date().toISOString(),
              },
            ]);
          }
          setIsExecuting(false);
          setStreamingContent("");

          try {
            const [updatedInter, updatedSession] = await Promise.all([
              fetchSessionInteractions(sessionId),
              fetchSessionDetail(sessionId),
            ]);
            setInteractions(updatedInter.items || []);
            setSession(updatedSession);
            draftRevisionRef.current = updatedSession.draft_revision || 0;

            if (
              updatedSession.phase !== "PREPARATION" &&
              updatedSession.phase !== "CLINICAL_ENCOUNTER"
            ) {
              const res = await fetchSessionResult(sessionId).catch(() => null);
              if (res) setResult(res);
            }
          } catch {
            //
          }
          resolve();
        },
        onError: async () => {
          setIsExecuting(false);
          setStreamingContent("");
          try {
            const [updatedInter, updatedSession] = await Promise.all([
              fetchSessionInteractions(sessionId),
              fetchSessionDetail(sessionId),
            ]);
            setInteractions(updatedInter.items || []);
            setSession(updatedSession);
            draftRevisionRef.current = updatedSession.draft_revision || 0;
          } catch {
            //
          }
          resolve();
        },
      });

      cleanupStreamRef.current = closeStream;
    });
  };

  useEffect(() => {
    loadData();

    return () => {
      if (cleanupStreamRef.current) {
        cleanupStreamRef.current();
      }
    };
  }, [sessionId]);

  useEffect(() => {
    if (!session?.phase_expires_at) {
      setTimeLeftSeconds(null);
      return;
    }

    const calcRemaining = () => {
      const expiresAt = new Date(session.phase_expires_at!).getTime();
      const diff = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      return diff;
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
  }, [session?.phase_expires_at, session?.phase]);

  const formatTimer = (seconds: number | null) => {
    if (seconds === null) return null;
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [interactions, streamingContent]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isExecuting || !session) return;
    const text = chatInput.trim();
    setChatInput("");

    const tempId = `temp_${Date.now()}`;
    const optimisticMessage: CAInteractionItem = {
      id: tempId,
      session_id: sessionId,
      sequence_number: interactions.length + 1,
      phase: session.phase,
      actor: "LEARNER",
      source_type: "LEARNER",
      interaction_type: "PATIENT_MESSAGE",
      content: text,
      created_at: new Date().toISOString(),
    };
    setInteractions((prev) => [...prev, optimisticMessage]);

    try {
      const clientReqId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const exec = await sendPatientMessage(sessionId, text, session.version, clientReqId);
      await subscribeToExecution(exec.execution_id);
    } catch {
      //
    }
  };

  const handlePhysicalExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examInput.trim() || isExecuting || !session) return;
    const text = examInput.trim();
    setExamInput("");

    try {
      const clientReqId = `exam_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const exec = await submitPhysicalExam(sessionId, text, session.version, clientReqId);
      await subscribeToExecution(exec.execution_id);
    } catch {
      //
    }
  };

  const handleInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!investigationInput.trim() || isExecuting || !session) return;
    const text = investigationInput.trim();
    setInvestigationInput("");

    try {
      const clientReqId = `inv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const exec = await requestInvestigation(sessionId, text, session.version, clientReqId);
      await subscribeToExecution(exec.execution_id);
    } catch {
      //
    }
  };

  const draftDebounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleDraftSave = (
    key: "case_presentation" | "self_assessment" | "case_discussion",
    values: Record<string, string>
  ) => {
    if (draftDebounceTimerRef.current) {
      clearTimeout(draftDebounceTimerRef.current);
    }
    draftDebounceTimerRef.current = setTimeout(async () => {
      try {
        const res = await saveMiniCexDraft(sessionId, {
          key,
          values,
          expected_revision: draftRevisionRef.current,
        });
        draftRevisionRef.current = res.revision;
      } catch (err: unknown) {
        // Neu bi conflict revision, dong bo lai session moi nhat
        const statusCode = (err as { status?: number })?.status;
        if (statusCode === 409) {
          fetchSessionDetail(sessionId).then((latest) => {
            draftRevisionRef.current = latest.draft_revision || 0;
          }).catch(() => {});
        }
      }
    }, 800);
  };

  const handleCasePresentation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presentationInput.trim() || isExecuting || !session) return;
    const text = presentationInput.trim();
    setPresentationInput("");

    try {
      const clientReqId = `pres_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const exec = await submitCasePresentation(sessionId, text, session.version, clientReqId);
      await subscribeToExecution(exec.execution_id);
      setActiveTab("evaluation");
    } catch {
      //
    }
  };

  const handleFinishEncounter = async () => {
    if (!session) return;
    setFinishing(true);
    try {
      const clientReqId = `fin_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const updated = await finishEncounter(sessionId, session.version, clientReqId);
      setSession(updated);
      setShowFinishConfirm(false);
      setActiveTab("presentation");
    } catch {
      //
    } finally {
      setFinishing(false);
    }
  };

  const handleSelfAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || (!selfWell.trim() && !selfImprove.trim())) return;
    setSubmittingSelf(true);
    try {
      const res = await submitSelfAssessment(sessionId, {
        performed_well: selfWell.trim() || undefined,
        needs_improvement: selfImprove.trim() || undefined,
        expected_version: result?.version || 1,
        session_expected_version: session.version,
      });
      setResult(res);
      const updatedSession = await fetchSessionDetail(sessionId);
      setSession(updatedSession);
    } catch {
      //
    } finally {
      setSubmittingSelf(false);
    }
  };

  const handleTriggerGenerateFeedback = async () => {
    if (!session || isExecuting) return;
    try {
      const clientReqId = `feed_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const exec = await generateFeedback(sessionId, session.version, clientReqId);
      await subscribeToExecution(exec.execution_id);
    } catch {
      //
    }
  };

  const handleActionPlan = async (accepted: boolean, customText?: string) => {
    if (!session || handlingActionPlan) return;
    setHandlingActionPlan(true);
    try {
      const clientReqId = `plan_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const updated = await submitActionPlan(sessionId, {
        accepted,
        expected_version: session.version,
        client_request_id: clientReqId,
        result_expected_version: result?.version,
        revised_action_plan: !accepted ? customText : undefined,
      });
      setSession(updated);
      const res = await fetchSessionResult(sessionId);
      setResult(res);
      setShowRevisePlanInput(false);
    } catch {
      //
    } finally {
      setHandlingActionPlan(false);
    }
  };

  const handleLearnerFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !learnerFeedbackComment.trim()) return;
    setSubmittingFeedback(true);
    try {
      const res = await submitLearnerFeedback(sessionId, {
        comment: learnerFeedbackComment.trim(),
        expected_version: result?.version || 1,
      });
      setResult(res);
    } catch {
      //
    } finally {
      setSubmittingFeedback(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner text="Đang đồng bộ phiên khám Mini-CEX..." />
      </div>
    );
  }

  const patient = record?.patient_info;
  const isEncounterPhase = session?.phase === "CLINICAL_ENCOUNTER";
  const isPresentationPhase = session?.phase === "CASE_PRESENTATION";
  const isEvaluationPhase =
    session?.phase === "SELF_ASSESSMENT" ||
    session?.phase === "FEEDBACK" ||
    session?.phase === "ACTION_PLAN" ||
    session?.phase === "COMPLETED";

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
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
                    Hồ sơ ca bệnh Mini-CEX
                  </SheetTitle>
                </SheetHeader>
                <div className="py-4 space-y-4 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Chẩn đoán mẫu</span>
                    <p className="font-semibold text-slate-800">{record?.title}</p>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Chuyên khoa</span>
                    <p className="font-semibold text-blue-700">{record?.specialty}</p>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Người bệnh</span>
                    <p className="font-semibold text-slate-800">
                      {patient?.display_name} • {patient?.sex === "MALE" ? "Nam" : "Nữ"},{" "}
                      {patient?.age} tuổi
                    </p>
                    <p className="text-slate-500 text-[11px] mt-1">{patient?.general_description}</p>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Phiên bản kiểm soát</span>
                    <p className="font-mono text-slate-700">v{session?.version}</p>
                  </div>
                  {isEncounterPhase && (
                    <div className="pt-4 border-t border-slate-100">
                      <Button
                        onClick={() => {
                          setMobileDrawerOpen(false);
                          setShowFinishConfirm(true);
                        }}
                        className="w-full bg-blue-600 text-white font-medium text-xs h-10 rounded-xl"
                      >
                        Kết thúc khám bệnh
                      </Button>
                    </div>
                  )}
                </div>
              </SheetContent>
            </Sheet>

            <div className="flex items-center gap-2">
              <span className="text-lg sm:text-xl font-bold tracking-tight">Mini-CEX</span>
              <span className="text-xs text-blue-200 border-l border-blue-800/80 pl-2.5 font-normal hidden sm:inline">
                Khám lâm sàng Bệnh nhân mô phỏng
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {timeLeftSeconds !== null && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 text-white border border-white/20 text-xs font-mono font-medium">
                <Clock className="h-3.5 w-3.5 text-blue-200" />
                <span>{timeLeftSeconds === 0 ? "Hết giờ — đang xử lý…" : formatTimer(timeLeftSeconds)}</span>
              </div>
            )}

            {isEncounterPhase ? (
              <Button
                onClick={() => setShowFinishConfirm(true)}
                className="bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs h-9 px-4 rounded-xl shadow-none cursor-pointer"
              >
                Kết thúc khám bệnh
              </Button>
            ) : (
              <Link
                href="/danh-gia"
                className="inline-flex items-center justify-center bg-white text-blue-900 hover:bg-slate-100 font-semibold text-xs h-9 px-4 rounded-xl shadow-none transition-colors"
              >
                <LogOut className="mr-1.5 h-3.5 w-3.5" />
                Về danh mục khảo thí
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="hidden lg:block lg:col-span-4 sticky top-22 space-y-4">
            <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                <h3 className="text-base font-bold text-slate-900">Hồ sơ ca bệnh</h3>
                <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-3 py-1 rounded-md">
                  {record?.specialty || "Lâm sàng"}
                </span>
              </div>

              <div className="space-y-4 text-sm">
                <div>
                  <span className="text-slate-400 block text-xs font-medium">Tên bệnh cảnh</span>
                  <p className="font-bold text-slate-800 text-sm sm:text-base mt-1">{record?.title}</p>
                </div>

                <div>
                  <span className="text-slate-400 block text-xs font-medium">Thông tin người bệnh</span>
                  <p className="font-semibold text-slate-900 text-sm mt-1">
                    {patient?.display_name || "Nguyễn Văn Bệnh"} •{" "}
                    {patient?.sex === "MALE" ? "Nam" : "Nữ"}, {patient?.age || 58} tuổi
                  </p>
                  <p className="text-slate-600 text-xs sm:text-sm mt-1.5 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                    {patient?.general_description ||
                      "Bệnh nhân nhập viện trong tình trạng mệt mỏi, khó thở, ho khan kéo dài."}
                  </p>
                </div>

                {record?.hpi?.chief_complaint && (
                  <div>
                    <span className="text-slate-400 block text-xs font-medium">Lý do đến khám</span>
                    <p className="font-semibold text-slate-800 mt-1">
                      {record.hpi.chief_complaint}
                    </p>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>Tiến trình hiện tại:</span>
                  <span className="font-bold text-blue-700 uppercase bg-blue-50 px-2 py-0.5 rounded">
                    {session?.phase}
                  </span>
                </div>
              </div>

              {isEncounterPhase && (
                <div className="pt-2">
                  <Button
                    onClick={() => setShowFinishConfirm(true)}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm h-11 rounded-xl shadow-none cursor-pointer"
                  >
                    Hoàn thành phần khám (Finish Encounter)
                  </Button>
                </div>
              )}
            </div>

            {result && (
              <div className="p-5 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h4 className="font-bold text-slate-900">Tổng quan kết quả</h4>
                  <span className="font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                    {result.status}
                  </span>
                </div>
                <div className="space-y-1.5 text-slate-600">
                  <p>Năng lực đã đánh giá: <span className="font-semibold text-slate-800">{result.competency_scores?.length || 0} mục</span></p>
                  <p>Mục trên form: <span className="font-semibold text-slate-800">{result.minicex_form?.sections.length || 0} mục</span></p>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 bg-white p-2 rounded-2xl shadow-xs overflow-x-auto">
              <button
                onClick={() => setActiveTab("history")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "history"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <MessageSquare className="h-4 w-4" />
                Hỏi bệnh
              </button>

              <button
                onClick={() => setActiveTab("exam")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "exam"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Stethoscope className="h-4 w-4" />
                Khám thực thể
              </button>

              <button
                onClick={() => setActiveTab("investigation")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "investigation"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Search className="h-4 w-4" />
                Cận lâm sàng
              </button>

              <button
                onClick={() => setActiveTab("presentation")}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "presentation"
                    ? "bg-[#0A3268] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <FileText className="h-4 w-4" />
                Trình bày ca bệnh
              </button>

              {isEvaluationPhase && (
                <button
                  onClick={() => setActiveTab("evaluation")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === "evaluation"
                      ? "bg-blue-600 text-white"
                      : "text-blue-700 bg-blue-50 hover:bg-blue-100"
                  }`}
                >
                  <Award className="h-4 w-4" />
                  Đánh giá & Phản hồi
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden flex flex-col h-[640px]">
              <div ref={chatContainerRef} className="flex-1 p-5 overflow-y-auto space-y-4">
                {activeTab === "history" && (
                  <div className="space-y-4">
                    {interactions
                      .filter((i) => {
                        const actor = i.source_type || i.actor;
                        return (
                          actor === "LEARNER" ||
                          actor === "PATIENT" ||
                          actor === "AI_PATIENT" ||
                          i.interaction_type === "MESSAGE" ||
                          i.interaction_type === "PATIENT_MESSAGE"
                        );
                      })
                      .map((item, idx) => {
                        const actor = item.source_type || item.actor;
                        const isLearner = actor === "LEARNER";
                        const rawContent = item.content;
                        const text =
                          typeof rawContent === "string"
                            ? rawContent
                            : typeof rawContent === "object" && rawContent !== null
                            ? (rawContent as { content?: string; text?: string }).content ||
                              (rawContent as { text?: string }).text ||
                              JSON.stringify(rawContent)
                            : "";

                        return (
                          <div
                            key={item.id || idx}
                            className={`flex gap-3 ${
                              isLearner ? "justify-end" : "justify-start"
                            }`}
                          >
                            {!isLearner && (
                              <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold shrink-0">
                                BN
                              </div>
                            )}
                            <div
                              className={`p-3.5 rounded-2xl max-w-[80%] text-xs sm:text-sm leading-relaxed ${
                                isLearner
                                  ? "bg-blue-600 text-white rounded-tr-xs"
                                  : "bg-slate-100 text-slate-800 rounded-tl-xs"
                              }`}
                            >
                              <p className="whitespace-pre-wrap">{text}</p>
                            </div>
                            {isLearner && (
                              <div className="h-8 w-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0">
                                BS
                              </div>
                            )}
                          </div>
                        );
                      })}

                    {isExecuting && (
                      <div className="flex gap-3 justify-start">
                        <div className="h-8 w-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold shrink-0">
                          BN
                        </div>
                        <div className="p-3.5 rounded-2xl max-w-[80%] text-xs sm:text-sm leading-relaxed bg-slate-100 text-slate-800 rounded-tl-xs">
                          {streamingContent ? (
                            <p className="whitespace-pre-wrap">{streamingContent}</p>
                          ) : (
                            <div className="flex items-center gap-1.5 py-1 px-1">
                              <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                              <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                              <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div ref={chatEndRef} />
                  </div>
                )}

                {activeTab === "exam" && (
                  <div className="space-y-4">
                    <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl text-xs text-blue-900 leading-relaxed">
                      Nhập thao tác khám thực thể (nhìn, sờ, gõ, nghe). Người bệnh mô phỏng AI sẽ cung cấp triệu chứng thực thể tương ứng.
                    </div>

                    {interactions
                      .filter((i) => i.interaction_type === "PHYSICAL_EXAM")
                      .map((item, idx) => {
                        const rawContent = item.content;
                        const text =
                          typeof rawContent === "string"
                            ? rawContent
                            : typeof rawContent === "object" && rawContent !== null
                            ? (rawContent as { examination?: string; content?: string }).examination ||
                              (rawContent as { content?: string }).content ||
                              JSON.stringify(rawContent)
                            : "";

                        return (
                          <div
                            key={item.id || idx}
                            className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs sm:text-sm"
                          >
                            <div className="flex items-center justify-between text-xs text-slate-500">
                              <span className="font-semibold text-slate-700">Khám thực thể</span>
                              <span>#seq {item.sequence_number}</span>
                            </div>
                            <p className="text-slate-800 whitespace-pre-wrap">{text}</p>
                            <ClinicalImages urls={item.image_urls || []} />
                          </div>
                        );
                      })}

                    {isExecuting && (
                      <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">Khám thực thể</span>
                          <span className="text-slate-400">Đang khám...</span>
                        </div>
                        {streamingContent ? (
                          <p className="text-slate-800 whitespace-pre-wrap">{streamingContent}</p>
                        ) : (
                          <div className="flex items-center gap-1.5 py-1">
                            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "investigation" && (
                  <div className="space-y-4">
                    <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl text-xs text-blue-900 leading-relaxed">
                      Nhập tên xét nghiệm hoặc thăm dò cận lâm sàng muốn chỉ định (ví dụ: Công thức máu, X-quang tim phổi thẳng, Siêu âm bụng...).
                    </div>

                    {interactions
                      .filter((i) => i.interaction_type === "INVESTIGATION")
                      .map((item, idx) => {
                        const rawContent = item.content;
                        const text =
                          typeof rawContent === "string"
                            ? rawContent
                            : typeof rawContent === "object" && rawContent !== null
                            ? (rawContent as { investigation_name?: string; content?: string }).investigation_name ||
                              (rawContent as { content?: string }).content ||
                              JSON.stringify(rawContent)
                            : "";

                        return (
                          <div
                            key={item.id || idx}
                            className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs sm:text-sm"
                          >
                            <div className="flex items-center justify-between text-xs text-slate-500">
                              <span className="font-semibold text-slate-700">Chỉ định CLS</span>
                              <span>#seq {item.sequence_number}</span>
                            </div>
                            <p className="text-slate-800 whitespace-pre-wrap">{text}</p>
                            <ClinicalImages urls={item.image_urls || []} />
                          </div>
                        );
                      })}

                    {isExecuting && (
                      <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">Chỉ định CLS</span>
                          <span className="text-slate-400">Đang đối chiếu...</span>
                        </div>
                        {streamingContent ? (
                          <p className="text-slate-800 whitespace-pre-wrap">{streamingContent}</p>
                        ) : (
                          <div className="flex items-center gap-1.5 py-1">
                            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "presentation" && (
                  <div className="space-y-4">
                    <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl text-xs text-amber-900 leading-relaxed">
                      <span className="font-bold">Hướng dẫn Đánh giá (Case Presentation):</span>
                      <br />
                      Sau khi hoàn thành phần khám và có kết quả cận lâm sàng, hãy tóm tắt bệnh án, đưa ra chẩn đoán xác định, chẩn đoán phân biệt, biện luận và kế hoạch điều trị. Hệ thống AI sẽ đánh giá theo năng lực và trả kết quả trên form Mini-CEX.
                    </div>

                    {interactions
                      .filter((i) => i.interaction_type === "CASE_PRESENTATION")
                      .map((item, idx) => {
                        const rawContent = item.content;
                        const text =
                          typeof rawContent === "string"
                            ? rawContent
                            : typeof rawContent === "object" && rawContent !== null
                            ? (rawContent as { content?: string }).content || JSON.stringify(rawContent)
                            : "";

                        return (
                          <div
                            key={item.id || idx}
                            className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs sm:text-sm"
                          >
                            <span className="text-xs font-semibold text-slate-700 block">
                              Bản tóm tắt bệnh án đã nộp
                            </span>
                            <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">{text}</p>
                          </div>
                        );
                      })}

                    {isExecuting && (
                      <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">Đánh giá theo năng lực</span>
                          <span className="text-slate-400">Đang phân tích...</span>
                        </div>
                        {streamingContent ? (
                          <p className="text-slate-800 whitespace-pre-wrap">{streamingContent}</p>
                        ) : (
                          <div className="flex items-center gap-1.5 py-1">
                            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                            <span className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "evaluation" && (
                  <div className="space-y-6 text-xs sm:text-sm">
                    {!!result?.minicex_form?.sections.length && (
                      <div className="space-y-3">
                        <h4 className="font-bold text-slate-900 text-sm">
                          Kết quả Mini-CEX
                        </h4>
                        <div className="space-y-2">
                          {result.minicex_form.sections.map((c) => {
                            const commentText = c.comment;
                            const isUnobserved = c.status === "UNOBSERVED" || c.status === "NOT_OBSERVED";
                            const levelVal = c.level;

                            return (
                              <div
                                key={c.code}
                                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                              >
                                <div className="space-y-0.5">
                                  <span className="font-semibold text-slate-800">
                                    {c.label}
                                  </span>
                                  {commentText && (
                                    <p className="text-slate-500 text-xs">{commentText}</p>
                                  )}
                                </div>
                                <span
                                  className={`font-bold px-3 py-1 rounded-md border shrink-0 text-xs ${
                                    isUnobserved
                                      ? "bg-slate-100 text-slate-500 border-slate-200"
                                      : levelVal === 4
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                      : levelVal === 3
                                      ? "bg-blue-50 text-blue-700 border-blue-300"
                                      : levelVal === 2
                                      ? "bg-amber-50 text-amber-700 border-amber-300"
                                      : "bg-rose-50 text-rose-700 border-rose-300"
                                  }`}
                                >
                                  {isUnobserved ? "Chưa quan sát" : levelVal ? result.minicex_form?.ratings.find(r => r.level === levelVal)?.label || `Level ${levelVal}` : "Đạt chuẩn"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {session?.phase === "SELF_ASSESSMENT" && (
                      <form onSubmit={handleSelfAssessment} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                        <h4 className="font-bold text-slate-900 text-sm">
                          Học viên tự nhận xét (Self Assessment)
                        </h4>
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-slate-700 block">
                            Phần thực hiện tốt:
                          </label>
                          <textarea
                            rows={2}
                            value={selfWell}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSelfWell(val);
                              handleDraftSave("self_assessment", {
                                performed_well: val,
                                needs_improvement: selfImprove,
                              });
                            }}
                            placeholder="Ví dụ: Đã khai thác đủ triệu chứng cơ năng, thái độ giao tiếp tốt..."
                            className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-slate-700 block">
                            Điểm cần cải thiện:
                          </label>
                          <textarea
                            rows={2}
                            value={selfImprove}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSelfImprove(val);
                              handleDraftSave("self_assessment", {
                                performed_well: selfWell,
                                needs_improvement: val,
                              });
                            }}
                            placeholder="Ví dụ: Chưa khám kỹ lồng ngực phía sau..."
                            className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                          />
                        </div>
                        <div className="flex justify-end pt-1">
                          <Button
                            type="submit"
                            disabled={submittingSelf || (!selfWell.trim() && !selfImprove.trim())}
                            className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs h-9 px-4 cursor-pointer"
                          >
                            {submittingSelf ? "Đang lưu..." : "Gửi nhận xét bản thân"}
                          </Button>
                        </div>
                      </form>
                    )}

                    {session?.phase === "FEEDBACK" && (
                      <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-slate-900 text-sm">
                            Phản hồi tổng quan & Kế hoạch hành động
                          </h4>
                          <Button
                            onClick={handleTriggerGenerateFeedback}
                            disabled={isExecuting}
                            className="bg-blue-600 text-white text-xs h-8 px-3 rounded-xl"
                          >
                            {isExecuting ? (
                              <div className="flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-bounce [animation-delay:-0.3s]" />
                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-bounce [animation-delay:-0.15s]" />
                                <span className="w-1.5 h-1.5 rounded-full bg-white animate-bounce" />
                              </div>
                            ) : (
                              "Sinh phản hồi AI"
                            )}
                          </Button>
                        </div>

                        {result?.feedback && (
                          <div className="space-y-2 text-xs text-slate-700">
                            <p className="font-medium">{result.feedback.overall_comment}</p>
                            {result.feedback.strengths && result.feedback.strengths.length > 0 && (
                              <p className="text-emerald-700">
                                <span className="font-semibold">Điểm mạnh:</span> {result.feedback.strengths.join(", ")}
                              </p>
                            )}
                            {result.feedback.areas_for_improvement && result.feedback.areas_for_improvement.length > 0 && (
                              <p className="text-amber-700">
                                <span className="font-semibold">Cần cải thiện:</span> {result.feedback.areas_for_improvement.join(", ")}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {session?.phase === "ACTION_PLAN" && (
                      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-slate-900 text-sm">
                            Xác nhận Kế hoạch Hành động (Action Plan)
                          </h4>
                          <span className="text-[11px] text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                            Phản hồi AI hỗ trợ • Giảng viên phê duyệt
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {result?.action_plan || "Kế hoạch rèn luyện tăng cường kỹ năng lâm sàng."}
                        </p>

                        {showRevisePlanInput ? (
                          <div className="space-y-2 pt-2 border-t border-slate-200">
                            <label className="text-xs font-semibold text-slate-700 block">
                              Đề xuất kế hoạch hành động điều chỉnh:
                            </label>
                            <textarea
                              value={revisedPlanText}
                              onChange={(e) => setRevisedPlanText(e.target.value)}
                              placeholder="Nhập nội dung kế hoạch hành động bạn muốn điều chỉnh hoặc bổ sung..."
                              rows={3}
                              className="w-full text-xs p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-600 bg-white"
                            />
                            <div className="flex gap-2">
                              <Button
                                onClick={() => handleActionPlan(false, revisedPlanText)}
                                disabled={handlingActionPlan || !revisedPlanText.trim()}
                                className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 px-3 rounded-lg"
                              >
                                Gửi kế hoạch đã sửa
                              </Button>
                              <Button
                                variant="outline"
                                onClick={() => setShowRevisePlanInput(false)}
                                className="text-xs h-8 px-3 rounded-lg border-slate-300"
                              >
                                Hủy bỏ
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex gap-2 pt-1">
                            <Button
                              onClick={() => handleActionPlan(true)}
                              disabled={handlingActionPlan}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-9 rounded-xl px-4 cursor-pointer"
                            >
                              Đồng ý kế hoạch hành động
                            </Button>
                            <Button
                              variant="outline"
                              onClick={() => {
                                setRevisedPlanText(result?.action_plan || "");
                                setShowRevisePlanInput(true);
                              }}
                              disabled={handlingActionPlan}
                              className="border-slate-300 text-slate-700 hover:bg-slate-100 text-xs h-9 rounded-xl px-4 cursor-pointer"
                            >
                              Chỉnh sửa kế hoạch
                            </Button>
                          </div>
                        )}
                      </div>
                    )}

                    {session?.status === "COMPLETED" && (
                      <div className="space-y-4">
                        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 space-y-1 text-xs">
                          <div className="flex items-center gap-1.5 font-bold text-sm">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            <span>Phiên khám đã hoàn tất toàn bộ tiến trình</span>
                          </div>
                          <p>Toàn bộ hồ sơ tương tác, đánh giá năng lực và kế hoạch hành động đã được ghi nhận.</p>
                        </div>

                        {result?.learnerfeedback ? (
                          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1 text-xs">
                            <span className="font-bold text-slate-800">Ý kiến phản hồi của học viên:</span>
                            <p className="text-slate-600 italic">{result.learnerfeedback.comment}</p>
                          </div>
                        ) : (
                          <form onSubmit={handleLearnerFeedback} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                            <h4 className="font-bold text-slate-900 text-sm">
                              Ý kiến / phản hồi của học viên (Learner Feedback)
                            </h4>
                            <p className="text-xs text-slate-500">
                              Chia sẻ thêm cảm nhận hoặc ý kiến đóng góp sau khi hoàn thành ca khám (phần này không ảnh hưởng đến kết quả đánh giá).
                            </p>
                            <textarea
                              rows={3}
                              value={learnerFeedbackComment}
                              onChange={(e) => setLearnerFeedbackComment(e.target.value)}
                              placeholder="Nhập cảm nhận hoặc ý kiến phản hồi của bạn..."
                              className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                            />
                            <div className="flex justify-end pt-1">
                              <Button
                                type="submit"
                                disabled={submittingFeedback || !learnerFeedbackComment.trim()}
                                className="bg-[#0A3268] hover:bg-blue-800 text-white text-xs h-9 px-4 rounded-xl cursor-pointer"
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

              <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                {activeTab === "history" && (
                  <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                    <input
                      type="text"
                      disabled={!isEncounterPhase || isExecuting}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={
                        isEncounterPhase
                          ? "Nhập câu hỏi bệnh với người bệnh (Bác thấy đau ở đâu, từ bao giờ?)..."
                          : "Đã kết thúc giai đoạn hỏi bệnh."
                      }
                      className="flex-1 h-10 px-4 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:border-blue-600 disabled:bg-slate-100"
                    />
                    <Button
                      type="submit"
                      disabled={!isEncounterPhase || isExecuting || !chatInput.trim()}
                      className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-none shrink-0"
                    >
                      {isExecuting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                  </form>
                )}

                {activeTab === "exam" && (
                  <form onSubmit={handlePhysicalExam} className="flex items-center gap-2">
                    <input
                      type="text"
                      disabled={!isEncounterPhase || isExecuting}
                      value={examInput}
                      onChange={(e) => setExamInput(e.target.value)}
                      placeholder={
                        isEncounterPhase
                          ? "Thao tác khám: Nghe phổi hai bên, đo mạch và huyết áp, bắt mạch quay..."
                          : "Đã kết thúc giai đoạn khám."
                      }
                      className="flex-1 h-10 px-4 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:border-blue-600 disabled:bg-slate-100"
                    />
                    <Button
                      type="submit"
                      disabled={!isEncounterPhase || isExecuting || !examInput.trim()}
                      className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-none shrink-0"
                    >
                      {isExecuting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Khám</span>}
                    </Button>
                  </form>
                )}

                {activeTab === "investigation" && (
                  <form onSubmit={handleInvestigation} className="flex items-center gap-2">
                    <input
                      type="text"
                      disabled={!isEncounterPhase || isExecuting}
                      value={investigationInput}
                      onChange={(e) => setInvestigationInput(e.target.value)}
                      placeholder={
                        isEncounterPhase
                          ? "Chỉ định xét nghiệm: X-Quang ngực thẳng, Khí máu động mạch, ECG..."
                          : "Đã kết thúc giai đoạn chỉ định."
                      }
                      className="flex-1 h-10 px-4 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:border-blue-600 disabled:bg-slate-100"
                    />
                    <Button
                      type="submit"
                      disabled={!isEncounterPhase || isExecuting || !investigationInput.trim()}
                      className="h-10 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-none shrink-0"
                    >
                      {isExecuting ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Chỉ định</span>}
                    </Button>
                  </form>
                )}

                {activeTab === "presentation" && (
                  <form onSubmit={handleCasePresentation} className="space-y-3">
                    <textarea
                      rows={3}
                      disabled={!isPresentationPhase || isExecuting}
                      value={presentationInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPresentationInput(val);
                        handleDraftSave("case_presentation", { content: val });
                      }}
                      placeholder={
                        isPresentationPhase
                          ? "Nhập tóm tắt bệnh án, chẩn đoán sơ bộ, chẩn đoán phân biệt và kế hoạch xử trí để AI chấm điểm..."
                          : "Phần nộp tóm tắt chỉ mở khi hoàn thành khám và ở giai đoạn Case Presentation."
                      }
                      className="w-full p-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-none focus:border-blue-600 resize-none disabled:bg-slate-100"
                    />
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        disabled={!isPresentationPhase || isExecuting || !presentationInput.trim()}
                        className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-none text-xs"
                      >
                        {isExecuting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
                        Nộp tóm tắt bệnh án
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <AlertDialog open={showFinishConfirm} onOpenChange={setShowFinishConfirm}>
        <AlertDialogContent className="w-[calc(100%-2rem)] sm:max-w-md rounded-2xl p-6 bg-white border border-slate-200">
          <AlertDialogHeader className="text-center sm:text-left space-y-2">
            <AlertDialogTitle className="text-base sm:text-lg font-bold text-slate-900">
              Kết thúc phiên khám bệnh
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Bạn có chắc chắn muốn kết thúc phần hỏi bệnh và khám thực thể? Hệ thống sẽ chuyển sang chặng Đánh giá (Case Presentation) để bạn tóm tắt bệnh án và nhận điểm lượng giá.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 flex flex-row items-center justify-end gap-3 bg-transparent p-0 border-t-0">
            <AlertDialogCancel
              disabled={finishing}
              className="flex-1 sm:flex-initial rounded-xl h-10 px-4 text-xs font-medium border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              Tiếp tục khám
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleFinishEncounter}
              disabled={finishing}
              className="flex-1 sm:flex-initial rounded-xl h-10 px-5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shadow-none"
            >
              {finishing ? "Đang xử lý..." : "Xác nhận kết thúc"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
