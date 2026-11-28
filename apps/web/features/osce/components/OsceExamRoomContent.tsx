"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  LogOut,
  Send,
  User,
  Activity,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  ArrowRight,
  ShieldAlert,
  Loader2,
} from "lucide-react";
import {
  fetchCurrentStation,
  submitStation,
  finishOsceSession,
  fetchOsceResult,
  getWebSocketToken,
  cancelOsceSession,
  startStationTimer,
} from "../services/osce.api";
import {
  CurrentStationData,
  OsceEvaluationResult,
  VideoCheckpoint,
} from "../types/osce.types";
import {
  SandboxedSimulationHost,
  SandboxedSimulationHostHandle,
} from "../3d_simulation/components/SandboxedSimulationHost";
import { SimBridgeTelemetryPayload } from "../3d_simulation/types/simulation.types";
import type { ExamTemplateConfig } from "@/features/osce-studio";

const TemplateStationPlayer = dynamic(
  () =>
    import("@/features/osce-studio").then((mod) => ({
      default: mod.TemplateStationPlayer,
    })),
  { ssr: false }
);

function parseUtcRemainingSeconds(deadlineAt: string | null | undefined, fallbackSeconds: number): number {
  if (!deadlineAt) return fallbackSeconds;
  const normalized = /([zZ]|[+-]\d{2}:\d{2})$/.test(deadlineAt) ? deadlineAt : `${deadlineAt}Z`;
  const targetMs = Date.parse(normalized);
  if (Number.isNaN(targetMs)) return fallbackSeconds;
  return Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
}

export function OsceExamRoomContent({ sessionId }: { sessionId: string }) {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [stationData, setStationData] = useState<CurrentStationData | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(300);
  const [checkpointTexts, setCheckpointTexts] = useState<Record<string, string>>({});
  const [isFinished, setIsFinished] = useState(false);
  const [resultData, setResultData] = useState<OsceEvaluationResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [earlySubmitOpen, setEarlySubmitOpen] = useState(false);
  const [finishSubmitOpen, setFinishSubmitOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(276);
  const [isMuted, setIsMuted] = useState(false);
  const [activeCheckpoint, setActiveCheckpoint] = useState<VideoCheckpoint | null>(null);
  const [answeredCheckpoints, setAnsweredCheckpoints] = useState<string[]>([]);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [messages, setMessages] = useState<Array<{ sender: "AI" | "USER"; text: string }>>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatStreaming, setChatStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [theoryAnswers, setTheoryAnswers] = useState<Record<string, string>>({});
  const [selectedTheoryQIndex, setSelectedTheoryQIndex] = useState(0);

  const [clinical3DAnswers, setClinical3DAnswers] = useState<Record<string, string>>({});
  const [clinical3DTelemetry, setClinical3DTelemetry] = useState<SimBridgeTelemetryPayload | null>(null);
  const sandboxedSimRef = useRef<SandboxedSimulationHostHandle>(null);
  const clinical3DTelemetryRef = useRef<any>(null);
  const [is3DReady, setIs3DReady] = useState<boolean>(true);
  const timerSyncedAttemptRef = useRef<string | null>(null);

  const isLastStation = !!(stationData && stationData.station_index >= stationData.total_stations);

  const stopStationResources = () => {
    if (sandboxedSimRef.current) {
      try {
        sandboxedSimRef.current.dispose();
      } catch {}
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
        videoRef.current.removeAttribute("src");
        videoRef.current.load();
      } catch {}
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
        wsRef.current = null;
      } catch {}
    }
  };

  useEffect(() => {
    return () => {
      stopStationResources();
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function load() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await fetchCurrentStation(sessionId);
        if (!isMounted) return;
        setStationData(data);
        if (data.session_status === "COMPLETED" || data.session_status === "FINALIZING") {
          if (data.session_status === "FINALIZING") {
            try {
              await finishOsceSession(sessionId);
            } catch {}
          }
          const res = await fetchOsceResult(sessionId);
          if (isMounted) {
            setResultData(res);
            setIsFinished(true);
            setIs3DReady(true);
          }
          return;
        }
        if (data.station_type === "CLINICAL_3D") {
          if (data.timer_started) {
            timerSyncedAttemptRef.current = data.attempt_id;
            setIs3DReady(true);
            setTimeLeft(parseUtcRemainingSeconds(data.deadline_at, data.time_limit_seconds || 300));
          } else {
            timerSyncedAttemptRef.current = null;
            setIs3DReady(false);
            setTimeLeft(data.time_limit_seconds || 300);
          }
        } else {
          setIs3DReady(true);
          setTimeLeft(parseUtcRemainingSeconds(data.deadline_at, data.time_limit_seconds || 300));
        }
      } catch (err: any) {
        if (isMounted) {
          setErrorMsg(err.message || "Không thể tải dữ liệu trạm thi");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    load();

    return () => {
      isMounted = false;
    };
  }, [sessionId]);

  useEffect(() => {
    if (stationData?.station_type === "VIDEO_CHECKPOINT" && stationData.video_url && videoRef.current) {
      const p = videoRef.current.play();
      if (p !== undefined) {
        p.then(() => setIsPlaying(true)).catch(() => {});
      }
    }
  }, [stationData?.video_url, stationData?.station_type]);

  useEffect(() => {
    if (stationData?.station_type !== "PATIENT_INTERVIEW" || !stationData?.attempt_id) {
      return;
    }

    let isMounted = true;
    let ws: WebSocket | null = null;

    async function initWs() {
      try {
        setChatError(null);
        const wsToken = await getWebSocketToken();
        if (!isMounted) return;
        const wsBaseUrl = process.env.NEXT_PUBLIC_OSCE_WS_URL || "ws://127.0.0.1:8001";
        const wsUrl = `${wsBaseUrl}/sessions/${sessionId}/current-station/chat?token=${wsToken}&enable_voice=false&attempt_id=${stationData!.attempt_id}`;
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          if (isMounted) setChatError(null);
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.event === "history" && Array.isArray(payload.messages)) {
              const formatted = payload.messages.map((m: any) => ({
                sender: m.sender === "STUDENT" || m.sender === "USER" ? "USER" : "AI",
                text: m.text,
              }));
              setMessages(formatted);
            } else if (payload.event === "reply_start") {
              setChatError(null);
              setChatStreaming(true);
            } else if (payload.event === "reply_end" && payload.message) {
              setMessages((prev) => [
                ...prev,
                { sender: "AI", text: payload.message.text },
              ]);
              setChatStreaming(false);
            } else if (payload.event === "reply_error" || payload.event === "error") {
              setChatStreaming(false);
              setChatError(payload.detail || "Không thể nhận phản hồi từ người bệnh ảo. Vui lòng thử gửi lại.");
            }
          } catch {
            setChatStreaming(false);
          }
        };

        ws.onerror = () => {
          if (isMounted) {
            setChatStreaming(false);
            setChatError("Kết nối hội thoại gặp sự cố. Vui lòng thử lại hoặc tải lại trang.");
          }
        };

        ws.onclose = () => {
          if (isMounted) {
            setChatStreaming(false);
          }
        };

        wsRef.current = ws;
      } catch {
        if (isMounted) {
          setChatStreaming(false);
          setChatError("Không thể kết nối tới người bệnh ảo.");
        }
      }
    }

    initWs();

    return () => {
      isMounted = false;
      if (ws) {
        ws.close();
      }
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
    };
  }, [sessionId, stationData?.attempt_id, stationData?.station_type]);

  const handle3DStationReady = useCallback(async () => {
    if (!stationData || stationData.station_type !== "CLINICAL_3D") return;
    const attemptId = stationData.attempt_id;
    if (timerSyncedAttemptRef.current === attemptId) {
      setIs3DReady(true);
      return;
    }
    timerSyncedAttemptRef.current = attemptId;
    try {
      const res = await startStationTimer(sessionId, attemptId);
      setTimeLeft(parseUtcRemainingSeconds(res.deadline_at, res.time_limit || stationData.time_limit_seconds || 300));
    } catch {
      setTimeLeft(stationData.time_limit_seconds || 300);
    } finally {
      setIs3DReady(true);
    }
  }, [sessionId, stationData]);

  const handleTemplateTelemetryChange = useCallback((payload: Record<string, any>) => {
    clinical3DTelemetryRef.current = payload;
  }, []);

  useEffect(() => {
    if (isFinished || timeLeft <= 0 || stationData?.session_status === "CANCELLED") return;
    if (stationData?.station_type === "CLINICAL_3D" && !is3DReady) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isFinished, timeLeft, stationData?.station_type, stationData?.session_status, is3DReady]);

  useEffect(() => {
    if (
      timeLeft === 0 &&
      !isFinished &&
      !loading &&
      stationData &&
      stationData.session_status !== "CANCELLED"
    ) {
      const isLast = stationData.station_index >= stationData.total_stations;
      if (isLast) {
        handleSubmitExam();
      } else {
        handleNextStation();
      }
    }
  }, [timeLeft, isFinished, loading, stationData]);

  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatStreaming]);

  const handleTimeUpdate = () => {
    if (!videoRef.current || !stationData?.checkpoints || activeCheckpoint) return;
    const cur = videoRef.current.currentTime;
    setCurrentTime(cur);

    for (const cp of stationData.checkpoints) {
      if (
        cur >= cp.timestamp_seconds &&
        !answeredCheckpoints.includes(cp.id)
      ) {
        videoRef.current.pause();
        setIsPlaying(false);
        setActiveCheckpoint(cp);
        break;
      }
    }
  };

  const handleCheckpointTextChange = (checkpointId: string, text: string) => {
    setCheckpointTexts((prev) => ({ ...prev, [checkpointId]: text }));
  };

  const handleConfirmCheckpointAnswer = () => {
    if (!activeCheckpoint) return;
    setAnsweredCheckpoints((prev) => [...prev, activeCheckpoint.id]);
    setActiveCheckpoint(null);
    if (videoRef.current) {
      videoRef.current.play();
      setIsPlaying(true);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatStreaming) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setChatError("Kết nối hội thoại chưa sẵn sàng. Vui lòng chờ giây lát hoặc tải lại trang.");
      return;
    }
    const userMsg = chatInput.trim();
    setChatError(null);
    setMessages((prev) => [...prev, { sender: "USER", text: userMsg }]);
    setChatInput("");
    wsRef.current.send(JSON.stringify({ type: "text", text: userMsg }));
    setChatStreaming(true);
  };

  const collectAnswersPayload = () => {
    let answersPayload: Array<{ question_id: string; answer_text: string }> = [];
    if (stationData?.station_type === "VIDEO_CHECKPOINT") {
      answersPayload = Object.entries(checkpointTexts).map(([qid, text]) => ({
        question_id: qid,
        answer_text: text.trim(),
      }));
    } else if (stationData?.station_type === "THEORY") {
      answersPayload = Object.entries(theoryAnswers).map(([qid, ans]) => ({
        question_id: qid,
        answer_text: ans,
      }));
    } else if (stationData?.station_type === "CLINICAL_3D") {
      answersPayload = Object.entries(clinical3DAnswers)
        .filter(([qid]) => /^[0-9a-fA-F]{24}$/.test(qid))
        .map(([qid, ans]) => ({
          question_id: qid,
          answer_text: ans,
        }));
    }
    return answersPayload;
  };

  const handleFinishExam = async (alreadyCompleted = false) => {
    if (isFinished) return;
    setIsFinalizing(true);
    setSubmitting(true);
    stopStationResources();
    try {
      if (!alreadyCompleted) {
        try {
          await finishOsceSession(sessionId);
        } catch (err: any) {
          if (!err.message || !err.message.includes("Session already submitted")) {
            throw err;
          }
        }
      }
      const res = await fetchOsceResult(sessionId);
      setResultData(res);
      setIsFinished(true);
    } catch (err: any) {
      setErrorMsg(err.message || "Không thể chấm kết quả bài thi");
    } finally {
      setIsFinalizing(false);
      setSubmitting(false);
    }
  };

  const handleNextStation = async () => {
    if (!stationData || submitting || isFinished || isFinalizing) return;
    setSubmitting(true);
    setErrorMsg(null);
    stopStationResources();
    try {
      let currentTelemetry: any = clinical3DTelemetryRef.current;
      if (stationData.station_type === "CLINICAL_3D" && sandboxedSimRef.current) {
        try {
          const finalTel = await sandboxedSimRef.current.requestFinalTelemetry();
          if (finalTel) {
            currentTelemetry = finalTel;
          }
        } catch {}
      }

      const answersPayload = collectAnswersPayload();
      const res = await submitStation(sessionId, {
        attempt_id: stationData.attempt_id,
        answers: answersPayload,
        telemetry: currentTelemetry,
      });

      if (res.is_finished) {
        await handleFinishExam(res.status === "COMPLETED");
        return;
      }

      const nextData = await fetchCurrentStation(sessionId);
      setCheckpointTexts({});
      setTheoryAnswers({});
      setClinical3DAnswers({});
      setClinical3DTelemetry(null);
      clinical3DTelemetryRef.current = null;
      setMessages([]);
      setSelectedTheoryQIndex(0);
      setActiveCheckpoint(null);
      setAnsweredCheckpoints([]);
      setIsPlaying(false);
      setCurrentTime(0);

      setStationData(nextData);
      if (nextData.station_type === "CLINICAL_3D" && !nextData.timer_started) {
        timerSyncedAttemptRef.current = null;
        setIs3DReady(false);
        setTimeLeft(nextData.time_limit_seconds || 300);
      } else {
        setIs3DReady(true);
        setTimeLeft(parseUtcRemainingSeconds(nextData.deadline_at, nextData.time_limit_seconds || 300));
      }
    } catch (err: any) {
      if (err.message && err.message.includes("Session already submitted")) {
        await handleFinishExam(true);
      } else {
        setErrorMsg(err.message || "Lỗi khi chuyển trạm thi");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitExam = async () => {
    if (!stationData || submitting || isFinished || isFinalizing) return;
    setSubmitting(true);
    setIsFinalizing(true);
    setErrorMsg(null);
    try {
      let currentTelemetry: any = clinical3DTelemetryRef.current;
      if (stationData.station_type === "CLINICAL_3D" && sandboxedSimRef.current) {
        try {
          const finalTel = await sandboxedSimRef.current.requestFinalTelemetry();
          if (finalTel) {
            currentTelemetry = finalTel;
          }
        } catch {}
      }

      const answersPayload = collectAnswersPayload();
      let submitCompleted = false;
      try {
        const subRes = await submitStation(sessionId, {
          attempt_id: stationData.attempt_id,
          answers: answersPayload,
          telemetry: currentTelemetry,
        });
        submitCompleted = subRes.status === "COMPLETED";
      } catch (err: any) {
        if (!err.message || !err.message.includes("Session already submitted")) {
          throw err;
        }
        submitCompleted = true;
      }
      await handleFinishExam(submitCompleted);
    } catch (err: any) {
      setErrorMsg(err.message || "Không thể chấm kết quả bài thi");
      setIsFinalizing(false);
      setSubmitting(false);
    }
  };

  const handleEarlySubmit = async () => {
    if (!stationData || submitting || isFinished || isFinalizing) return;
    setSubmitting(true);
    setIsFinalizing(true);
    setErrorMsg(null);
    try {
      let currentTelemetry: any = clinical3DTelemetryRef.current;
      if (stationData.station_type === "CLINICAL_3D" && sandboxedSimRef.current) {
        try {
          const finalTel = await sandboxedSimRef.current.requestFinalTelemetry();
          if (finalTel) {
            currentTelemetry = finalTel;
          }
        } catch {}
      }

      const answersPayload = collectAnswersPayload();
      try {
        await submitStation(sessionId, {
          attempt_id: stationData.attempt_id,
          answers: answersPayload,
          telemetry: currentTelemetry,
        });
      } catch {}
      await handleFinishExam();
    } catch (err: any) {
      setErrorMsg(err.message || "Không thể nộp bài sớm");
      setIsFinalizing(false);
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-10 h-10 border-4 border-[#0A3268] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (errorMsg && !stationData) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white border border-red-200 p-6 max-w-md w-full space-y-4 text-center">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">Không thể vào phòng thi</h2>
          <p className="text-xs text-slate-600">{errorMsg}</p>
          <button
            onClick={() => router.push("/chay-tram")}
            className="w-full py-2 bg-[#0A3268] text-white text-xs font-bold"
          >
            Quay về danh sách trạm
          </button>
        </div>
      </div>
    );
  }

  if (stationData?.session_status === "CANCELLED") {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="bg-white border border-slate-200 p-6 max-w-md w-full space-y-4 text-center shadow-sm">
          <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">Phiên thi đã bị hủy bỏ</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Phiên thi này đã được ghi nhận hủy bỏ và không được chấm điểm. Bạn có thể quay lại sảnh thi để bắt đầu phiên luyện tập mới.
          </p>
          <button
            type="button"
            onClick={() => router.push("/chay-tram")}
            className="w-full py-2 bg-[#0A3268] text-white text-xs font-bold hover:bg-blue-800 transition-colors cursor-pointer"
          >
            Quay về sảnh thi
          </button>
        </div>
      </div>
    );
  }

  if (isFinished && resultData) {
    const isPassed = resultData.pass_status === "PASSED";
    const percent = Math.round((resultData.total_score / (resultData.max_score || 1)) * 100);

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col antialiased">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 bg-[#0A3268] text-white flex items-center justify-center font-bold text-xs">
              H
            </div>
            <span className="font-bold text-slate-900 text-xs sm:text-sm">
              HMU OSCE • Báo Cáo Kết Quả Lượng Giá
            </span>
          </div>
          <button
            type="button"
            onClick={() => router.push("/chay-tram")}
            className="text-xs text-slate-600 hover:text-slate-900 flex items-center gap-1 font-semibold"
          >
            <span>Thoát phòng thi</span>
          </button>
        </header>

        <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 space-y-6">
          <div className={`bg-white border-t-4 ${isPassed ? "border-t-emerald-600" : "border-t-rose-600"} border border-slate-200 p-6 shadow-sm space-y-6`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className={`text-[11px] font-bold uppercase px-2.5 py-0.5 border ${
                  isPassed
                    ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                    : "text-rose-700 bg-rose-50 border-rose-200"
                }`}>
                  {isPassed ? "Đạt chuẩn đánh giá" : "Chưa đạt chuẩn đánh giá"}
                </span>
                <h2 className="text-xl font-bold text-slate-900">
                  Bảng Kết Quả & Đánh Giá Năng Lực Lâm Sàng
                </h2>
                <p className="text-xs text-slate-500">
                  Hệ thống chấm điểm chuẩn hóa Y khoa tích hợp Giám khảo AI OSCE
                </p>
              </div>

              <div className="flex items-center gap-6 bg-slate-50 p-4 border border-slate-200 shrink-0">
                <div className="text-center">
                  <div className="text-xs text-slate-400 font-medium">Tổng điểm</div>
                  <div className="text-2xl font-bold text-slate-900">
                    {resultData.total_score} <span className="text-sm font-normal text-slate-400">/ {resultData.max_score}</span>
                  </div>
                </div>
                <div className="w-px h-8 bg-slate-200" />
                <div className="text-center">
                  <div className="text-xs text-slate-400 font-medium">Tỷ lệ</div>
                  <div className={`text-2xl font-bold ${isPassed ? "text-emerald-600" : "text-rose-600"}`}>
                    {percent}%
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => router.push("/chay-tram")}
                className="px-4 py-2 bg-[#0A3268] text-white text-xs font-semibold hover:bg-blue-800 transition-colors"
              >
                Luyện tập phiên mới
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-bold text-slate-900 text-sm">
              Chi tiết điểm số từng trạm thi ({resultData.station_results.length} trạm)
            </h3>

            {resultData.station_results.map((st, idx) => (
              <div key={idx} className="bg-white border border-slate-200 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="space-y-0.5">
                    <span className="text-[11px] font-bold text-blue-700 uppercase">
                      Trạm {st.station_index} • {st.station_type}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">{st.title}</h4>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-bold text-slate-900">
                      {st.score} <span className="text-xs text-slate-400">/ {st.max_score}đ</span>
                    </div>
                  </div>
                </div>

                {st.feedback && (
                  <div className="p-3 bg-blue-50/60 border border-blue-200 text-xs text-blue-900 space-y-1">
                    <span className="font-bold">Nhận xét của Hội đồng giám khảo:</span>
                    <p className="leading-relaxed">{st.feedback}</p>
                  </div>
                )}

                {st.checkpoints && st.checkpoints.length > 0 && (
                  <div className="space-y-3 pt-1">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                      Danh sách tiêu chí / câu hỏi lượng giá:
                    </span>
                    <div className="space-y-2">
                      {st.checkpoints.map((cp, cIdx) => (
                        <div
                          key={cIdx}
                          className={`p-3 border text-xs space-y-1.5 ${
                            cp.is_correct ? "border-emerald-200 bg-emerald-50/30" : "border-slate-200 bg-slate-50/50"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800">
                              {cp.timestamp ? `[${cp.timestamp}] ` : ""}{cp.question}
                            </span>
                            <span className={`font-bold ${cp.is_correct ? "text-emerald-700" : "text-slate-500"}`}>
                              +{cp.score}đ
                            </span>
                          </div>
                          <div className="text-slate-600">
                            <strong>Đáp án của bạn: </strong>
                            <span className={cp.is_correct ? "text-emerald-800 font-semibold" : "text-rose-700"}>
                              {cp.user_answer}
                            </span>
                          </div>
                          {cp.correct_answer && (
                            <div className="text-slate-600">
                              <strong>Đáp án đúng: </strong>
                              <span className="text-emerald-800 font-semibold">{cp.correct_answer}</span>
                            </div>
                          )}
                          {cp.explanation && (
                            <p className="text-[11px] text-slate-500 pt-1 italic">
                              {cp.explanation}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col antialiased">
      {isFinalizing && (
        <div className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center animate-in fade-in duration-200">
          <div className="bg-white border border-slate-200 max-w-md w-full p-8 shadow-2xl space-y-6 flex flex-col items-center">
            <div className="relative flex items-center justify-center">
              <div className="w-16 h-16 rounded-full border-4 border-slate-100 border-t-[#0A3268] animate-spin" />
              <Activity className="w-7 h-7 text-[#0A3268] absolute animate-pulse" />
            </div>

            <div className="space-y-2">
              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 uppercase tracking-wide">
                Hệ thống OSCE AI đang xử lý
              </span>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Đang nộp bài & Tổng hợp kết quả
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
                Hội đồng giám khảo AI đang phân tích dữ liệu lượng giá lâm sàng và tính toán điểm số chuẩn hóa. Quá trình này có thể mất từ 5 – 15 giây, vui lòng không tắt hoặc tải lại trang.
              </p>
            </div>

            <div className="w-full bg-slate-50 border border-slate-200 p-3.5 space-y-2.5 text-left">
              <div className="flex items-center gap-2.5 text-xs text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Ghi nhận dữ liệu các trạm thi</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-700 font-semibold">
                <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                <span>AI đối chiếu tiêu chí và chuẩn năng lực chuyên môn</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-400">
                <div className="w-4 h-4 rounded-full border border-slate-300 shrink-0 flex items-center justify-center text-[9px] font-mono">3</div>
                <span>Hoàn tất bảng điểm và nhận xét chi tiết</span>
              </div>
            </div>
          </div>
        </div>
      )}
      <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-[#0A3268] text-white flex items-center justify-center font-bold text-xs">
            H
          </div>
          <div>
            <span className="font-bold text-slate-900 text-xs sm:text-sm">
              HMU OSCE • Phòng Thi Chạy Trạm Lâm Sàng
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCancelModalOpen(true)}
          className="text-xs text-slate-600 hover:text-slate-900 flex items-center gap-1.5 font-medium cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Thoát phòng thi</span>
        </button>
      </header>

      <main
        className={`flex-1 w-full mx-auto p-3 sm:p-5 space-y-3 flex flex-col ${
          stationData?.station_type === "CLINICAL_3D" ? "max-w-[1680px]" : "max-w-5xl"
        }`}
      >
        <div className="bg-white border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5">
                Trạm {stationData?.station_index} / {stationData?.total_stations}
              </span>
              <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5">
                {stationData?.station_type === "VIDEO_CHECKPOINT" && "Video Checkpoint"}
                {stationData?.station_type === "PATIENT_INTERVIEW" && "Hỏi bệnh AI"}
                {stationData?.station_type === "THEORY" && "Lý thuyết lâm sàng"}
                {stationData?.station_type === "CLINICAL_3D" && "Mô phỏng 3D"}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {stationData?.title}
            </h2>
            {stationData?.instruction &&
              stationData.station_type !== "CLINICAL_3D" &&
              stationData.station_type !== "PATIENT_INTERVIEW" && (
                <p className="text-xs text-slate-500 line-clamp-1">{stationData.instruction}</p>
              )}
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5">
              <Clock className={`w-4 h-4 ${timeLeft < 60 ? "text-red-600 animate-pulse" : "text-blue-700"}`} />
              <span className={`font-mono text-sm font-bold ${timeLeft < 60 ? "text-red-600" : "text-slate-800"}`}>
                {formatTimer(timeLeft)}
              </span>
            </div>

            {!isLastStation ? (
              <>
                <button
                  type="button"
                  disabled={submitting || isFinalizing}
                  onClick={() => setEarlySubmitOpen(true)}
                  className="px-3 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-500" />
                  <span>Nộp bài sớm</span>
                </button>

                <button
                  type="button"
                  disabled={submitting || isFinalizing}
                  onClick={handleNextStation}
                  className="px-4 py-2 bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {submitting && !isFinalizing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Chuyển trạm tiếp theo</span>
                  )}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={submitting || isFinalizing}
                onClick={() => setFinishSubmitOpen(true)}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {isFinalizing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Nộp bài thi</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {cancelModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-100">
            <div className="bg-white border border-slate-300 max-w-sm w-full p-5 space-y-4 shadow-2xl rounded-xl">
              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 text-base">Xác nhận hủy bài thi & rời phòng</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Bạn đang trong phòng thi. Nếu thoát về màn hình chính bây giờ, phiên thi sẽ bị hủy bỏ và hoàn toàn không được chấm điểm. Bạn có chắc chắn muốn thoát?
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => setCancelModalOpen(false)}
                  className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  Ở lại làm tiếp
                </button>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={async () => {
                    setIsCancelling(true);
                    stopStationResources();
                    try {
                      await cancelOsceSession(sessionId);
                    } catch (e) {
                      console.error("Failed to cancel session:", e);
                    } finally {
                      setCancelModalOpen(false);
                      router.push("/chay-tram");
                    }
                  }}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isCancelling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isCancelling ? "Đang hủy..." : "Hủy bài thi & Rời phòng"}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {earlySubmitOpen && !isFinalizing && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-100">
            <div className="bg-white border border-slate-300 max-w-sm w-full p-5 space-y-4 shadow-2xl rounded-xl">
              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 text-base">Xác nhận nộp bài sớm</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Bạn đang ở trạm {stationData?.station_index}/{stationData?.total_stations}. Bạn có chắc chắn muốn nộp bài sớm và kết thúc toàn bộ bài thi ngay bây giờ? Các trạm chưa hoàn thành sẽ không được tính điểm.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEarlySubmitOpen(false)}
                  className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Làm bài tiếp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEarlySubmitOpen(false);
                    handleEarlySubmit();
                  }}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Xác nhận nộp bài sớm
                </button>
              </div>
            </div>
          </div>
        )}

        {finishSubmitOpen && !isFinalizing && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-100">
            <div className="bg-white border border-slate-300 max-w-sm w-full p-5 space-y-4 shadow-2xl rounded-xl">
              <div className="space-y-1">
                <h3 className="font-bold text-slate-900 text-base">Xác nhận nộp bài thi</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Bạn đang ở trạm thi cuối cùng. Bạn có chắc chắn muốn nộp bài và hoàn thành đánh giá OSCE?
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setFinishSubmitOpen(false)}
                  className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Xem lại bài
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFinishSubmitOpen(false);
                    handleSubmitExam();
                  }}
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  Xác nhận nộp bài
                </button>
              </div>
            </div>
          </div>
        )}

        {stationData?.station_type === "VIDEO_CHECKPOINT" && (
          <div className="relative bg-black border border-slate-300 w-full aspect-video overflow-hidden shadow-md flex items-center justify-center">
            <video
              ref={videoRef}
              src={stationData.video_url}
              className="w-full h-full object-contain"
              autoPlay
              playsInline
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={(e) => {
                setDuration(e.currentTarget.duration || 276);
                if (videoRef.current) {
                  videoRef.current.play().catch(() => {});
                }
              }}
            />

            {!stationData.video_url && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-300 bg-slate-900/90 z-20">
                <AlertCircle className="w-10 h-10 text-amber-400 mb-2" />
                <p className="text-sm font-bold text-white">Chưa thể tải video trạm thi</p>
                <p className="text-xs text-slate-400 mt-1 max-w-sm">
                  Đường dẫn video rỗng hoặc không thể kết nối tới máy chủ lưu trữ tài nguyên MinIO.
                </p>
              </div>
            )}

            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-4 flex flex-col gap-2">
              <div className="relative w-full h-2 bg-slate-600 cursor-pointer">
                <div
                  className="absolute left-0 top-0 bottom-0 bg-blue-500"
                  style={{ width: `${(currentTime / (duration || 1)) * 100}%` }}
                />
                {stationData.checkpoints?.map((cp) => {
                  const pct = (cp.timestamp_seconds / (duration || 1)) * 100;
                  const isDone = answeredCheckpoints.includes(cp.id);
                  return (
                    <div
                      key={cp.id}
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full flex items-center justify-center cursor-pointer border border-white text-[9px] font-bold ${
                        isDone ? "bg-emerald-500 text-white" : "bg-amber-400 text-slate-900"
                      }`}
                      style={{ left: `${pct}%` }}
                      title={`Checkpoint ${formatTimer(cp.timestamp_seconds)}`}
                    >
                      ?
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-white text-xs pt-1">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (!videoRef.current) return;
                      if (isPlaying) {
                        videoRef.current.pause();
                        setIsPlaying(false);
                      } else {
                        videoRef.current.play();
                        setIsPlaying(true);
                      }
                    }}
                    className="hover:text-blue-400 cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!videoRef.current) return;
                      videoRef.current.muted = !isMuted;
                      setIsMuted(!isMuted);
                    }}
                    className="hover:text-blue-400 cursor-pointer"
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <span className="font-mono text-[11px] text-slate-300">
                    {formatTimer(currentTime)} / {formatTimer(duration)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-amber-300 font-semibold uppercase bg-black/40 px-2 py-0.5 border border-amber-300/40">
                    Chế độ giám sát thi
                  </span>
                </div>
              </div>
            </div>

            {activeCheckpoint && (() => {
              const currentText = checkpointTexts[activeCheckpoint.id] || "";
              const canConfirm = currentText.trim().length > 0;

              return (
                <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4 z-50">
                  <div className="bg-white border border-slate-300 max-w-lg w-full p-6 space-y-4 shadow-2xl animate-in zoom-in-95">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-amber-700 uppercase bg-amber-50 px-2 py-0.5 border border-amber-200">
                          Checkpoint {formatTimer(activeCheckpoint.timestamp_seconds)} • {activeCheckpoint.score} Điểm
                        </span>
                        <span className="text-[11px] font-bold text-amber-800 bg-amber-100/70 border border-amber-300 px-2 py-0.5">
                          Tự luận ngắn
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">Dừng bắt buộc</span>
                    </div>

                    <p className="text-sm font-bold text-slate-900 leading-snug">
                      {activeCheckpoint.question_content}
                    </p>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">
                        Nhập câu trả lời chuyên môn của bạn:
                      </label>
                      <textarea
                        rows={4}
                        value={currentText}
                        onChange={(e) => handleCheckpointTextChange(activeCheckpoint.id, e.target.value)}
                        placeholder="Nhập câu trả lời chuyên môn..."
                        className="w-full p-3 border border-slate-300 text-xs focus:outline-none focus:border-[#0A3268] resize-none"
                        autoFocus
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!canConfirm}
                      onClick={handleConfirmCheckpointAnswer}
                      className="w-full py-2.5 bg-[#0A3268] hover:bg-blue-800 disabled:opacity-50 text-white font-bold text-xs uppercase cursor-pointer transition-colors"
                    >
                      Xác nhận đáp án & Tiếp tục video
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {stationData?.station_type === "PATIENT_INTERVIEW" && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1">
            <div className="md:col-span-4 space-y-4">
              <div className="bg-amber-50/60 border border-amber-200 p-4 space-y-2 text-xs">
                <h3 className="font-bold text-amber-900 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-700" />
                  Hướng dẫn trạm thi
                </h3>
                <p className="text-amber-800 leading-relaxed">
                  {stationData.instruction || "Bạn là bác sĩ khám ban đầu. Hãy khai thác bệnh sử của người bệnh ảo để định hướng chẩn đoán."}
                </p>
              </div>

              {stationData.patient_profile && (
                <div className="bg-white border border-slate-200 p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <h4 className="font-bold text-slate-900">Hồ sơ người bệnh ảo</h4>
                    <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 border border-emerald-200">
                      Trực tuyến
                    </span>
                  </div>
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900 text-sm">{stationData.patient_profile.name}</p>
                    <p className="text-slate-500">
                      {stationData.patient_profile.age} tuổi • {stationData.patient_profile.gender === "MALE" ? "Nam" : "Nữ"}
                      {stationData.patient_profile.patient_group ? ` • Khoa ${stationData.patient_profile.patient_group}` : ""}
                    </p>
                    {stationData.patient_profile.description && (
                      <p className="text-slate-600 pt-2 leading-relaxed">
                        <strong>Mô tả bệnh cảnh: </strong>
                        {stationData.patient_profile.description}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="md:col-span-8 bg-white border border-slate-200 flex flex-col h-[520px]">
              <div className="p-3 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <span className="text-xs font-bold text-slate-800">
                  Hội thoại khám bệnh trực tiếp với AI Patient
                </span>
              </div>

              <div className="flex-1 p-4 overflow-y-auto space-y-3">
                {messages.length === 0 && (
                  <div className="text-center text-slate-400 text-xs py-10">
                    Bắt đầu đặt câu hỏi cho người bệnh...
                  </div>
                )}
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start gap-2.5 ${m.sender === "USER" ? "justify-end" : "justify-start"}`}
                  >
                    {m.sender === "AI" && (
                      <div className="w-7 h-7 bg-teal-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
                        BN
                      </div>
                    )}
                    <div
                      className={`max-w-[75%] p-3 text-xs leading-relaxed ${
                        m.sender === "USER"
                          ? "bg-[#0A3268] text-white"
                          : "bg-slate-100 text-slate-800"
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))}
                {chatStreaming && (
                  <div className="flex items-center gap-2 text-slate-400 text-xs italic">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Người bệnh đang trả lời...</span>
                  </div>
                )}
                {chatError && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    <span>{chatError}</span>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={handleSendChat} className="p-3 border-t border-slate-200 flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Nhập câu hỏi khám bệnh cho người bệnh..."
                  className="flex-1 h-10 px-3 border border-slate-300 text-xs focus:outline-none focus:border-[#0A3268]"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || chatStreaming}
                  className="h-10 px-4 bg-[#0A3268] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {stationData?.station_type === "THEORY" && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1">
            <div className="md:col-span-4 bg-white border border-slate-200 p-4 space-y-3">
              <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider border-b border-slate-100 pb-2">
                Danh sách câu hỏi trạm thi ({stationData.theory_questions?.length || 0})
              </h3>
              <div className="space-y-2">
                {(stationData.theory_questions || []).map((q, i) => {
                  const hasAnswer = !!theoryAnswers[q.id]?.trim();
                  return (
                    <button
                      key={q.id}
                      onClick={() => setSelectedTheoryQIndex(i)}
                      className={`w-full p-2.5 text-left border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                        selectedTheoryQIndex === i
                          ? "bg-blue-50 border-blue-600 text-blue-900"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="truncate pr-2">Câu {i + 1}: {q.question_content}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 shrink-0 ${
                        hasAnswer ? "text-emerald-700 bg-emerald-50" : "text-slate-400 bg-slate-100"
                      }`}>
                        {hasAnswer ? "Đã ghi nhận" : "Chưa trả lời"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-8 bg-white border border-slate-200 p-5 space-y-4 flex flex-col">
              {stationData.theory_questions && stationData.theory_questions[selectedTheoryQIndex] ? (
                <>
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-blue-700 uppercase">
                      Câu hỏi {selectedTheoryQIndex + 1} / {stationData.theory_questions.length}
                    </span>
                    <p className="text-sm font-bold text-slate-900 leading-relaxed">
                      {stationData.theory_questions[selectedTheoryQIndex].question_content}
                    </p>
                  </div>

                  <div className="flex-1 space-y-2">
                    <label className="text-xs font-semibold text-slate-600">Câu trả lời tự luận của bạn:</label>
                    <textarea
                      rows={8}
                      placeholder="Nhập lập luận và câu trả lời chuyên môn..."
                      value={theoryAnswers[stationData.theory_questions[selectedTheoryQIndex].id] || ""}
                      onChange={(e) =>
                        setTheoryAnswers({
                          ...theoryAnswers,
                          [stationData.theory_questions![selectedTheoryQIndex].id]: e.target.value,
                        })
                      }
                      className="w-full p-3 border border-slate-300 text-xs focus:outline-none focus:border-[#0A3268] resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={selectedTheoryQIndex === 0}
                      onClick={() => setSelectedTheoryQIndex((prev) => Math.max(0, prev - 1))}
                      className="px-3 py-1.5 border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      Câu trước
                    </button>
                    <button
                      type="button"
                      disabled={selectedTheoryQIndex >= stationData.theory_questions.length - 1}
                      onClick={() => setSelectedTheoryQIndex((prev) => Math.min(stationData.theory_questions!.length - 1, prev + 1))}
                      className="px-3 py-1.5 bg-[#0A3268] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Câu tiếp theo
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-center text-slate-400 text-xs py-10">Không có câu hỏi lý thuyết.</div>
              )}
            </div>
          </div>
        )}

        {stationData?.station_type === "CLINICAL_3D" && (
          <div className="relative grid grid-cols-1 md:grid-cols-12 gap-4 flex-1 min-h-[calc(100vh-156px)]">
            {!is3DReady && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-white/95 border border-slate-200 gap-3">
                <Loader2 className="h-8 w-8 animate-spin text-[#0A3268]" />
                <p className="text-sm font-semibold text-slate-800">
                  Đang chuẩn bị không gian trạm thi...
                </p>
                <p className="text-xs text-slate-500">
                  Thời gian làm bài sẽ tự động bắt đầu ngay khi mô hình sẵn sàng.
                </p>
              </div>
            )}

            <div className="md:col-span-8 bg-slate-950 border border-slate-300 overflow-hidden flex flex-col relative shadow-sm h-[calc(100vh-156px)] min-h-[640px]">
              {stationData.clinical_3d?.runtime_mode === "DECLARATIVE_TEMPLATE" &&
              stationData.clinical_3d?.template_config ? (
                <TemplateStationPlayer
                  key={stationData.attempt_id}
                  config={stationData.clinical_3d.template_config as ExamTemplateConfig}
                  onTelemetryChange={handleTemplateTelemetryChange}
                  onReady={handle3DStationReady}
                />
              ) : (
                <SandboxedSimulationHost
                  key={stationData.attempt_id}
                  ref={sandboxedSimRef}
                  bundleUrl={stationData.clinical_3d?.bundle_url}
                  stationCode={stationData.clinical_3d?.station_code}
                  sessionId={sessionId}
                  stationId={stationData.clinical_3d?.id || stationData.attempt_id}
                  timeLimitSeconds={stationData.time_limit_seconds || 300}
                  onTelemetryUpdate={(tel) => {
                    clinical3DTelemetryRef.current = tel;
                    setClinical3DTelemetry(tel);
                  }}
                  onSimulationReady={handle3DStationReady}
                  onExitRequest={() => setCancelModalOpen(true)}
                />
              )}
            </div>

            <div className="md:col-span-4 bg-white border border-slate-200 flex flex-col h-[calc(100vh-156px)] min-h-[640px] overflow-hidden shadow-2xs">
              <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-blue-700 uppercase bg-blue-50 border border-blue-200 px-2 py-0.5">
                    {stationData.clinical_3d?.specialty || "Lâm sàng"}
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    Bệnh cảnh & Biện luận lâm sàng
                  </span>
                </div>
                {clinical3DTelemetry?.score !== undefined && (
                  <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 border border-emerald-200">
                    Thao tác: {clinical3DTelemetry.score}/{clinical3DTelemetry.max_score || 10}đ
                  </span>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {(stationData.instruction || stationData.clinical_3d?.instruction) && (
                  <div className="p-3.5 bg-amber-50/70 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                    <div className="font-bold flex items-center gap-1.5 text-amber-900">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Thông tin bệnh nhân & Chỉ dẫn trạm thi</span>
                    </div>
                    <p className="leading-relaxed text-amber-950">
                      {stationData.instruction || stationData.clinical_3d?.instruction}
                    </p>
                  </div>
                )}

                <div className="space-y-3.5">
                  <span className="text-xs font-bold text-slate-900 uppercase tracking-wide block border-b border-slate-200 pb-1.5">
                    Danh sách câu hỏi lượng giá ({stationData.clinical_3d?.reasoning_questions?.length || 0})
                  </span>

                  {stationData.clinical_3d?.reasoning_questions && stationData.clinical_3d.reasoning_questions.length > 0 ? (
                    stationData.clinical_3d.reasoning_questions.map((q, idx) => (
                      <div key={q.id || idx} className="space-y-1.5 bg-slate-50/60 border border-slate-200 p-3">
                        <label className="text-xs font-bold text-slate-900 block leading-relaxed">
                          <span className="text-blue-700 mr-1.5">Câu {idx + 1}:</span>
                          {q.question_content}
                          <span className="text-slate-500 font-semibold text-[11px] ml-1.5">({q.max_score}đ)</span>
                        </label>
                        <textarea
                          rows={4}
                          placeholder="Nhập nhận định triệu chứng, chẩn đoán sơ bộ và hướng xử trí..."
                          value={clinical3DAnswers[q.id] || ""}
                          onChange={(e) =>
                            setClinical3DAnswers((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          className="w-full p-2.5 bg-white border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#0A3268] resize-none"
                        />
                      </div>
                    ))
                  ) : (
                    <div className="text-center text-slate-500 text-xs py-6 border border-dashed border-slate-200 bg-slate-50/50 px-4">
                      Trạm này chỉ đánh giá thao tác thực hành (không có câu hỏi biện luận).
                    </div>
                  )}
                </div>

                {clinical3DTelemetry?.details && clinical3DTelemetry.details.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide block">
                      Tiến độ thao tác kỹ thuật:
                    </span>
                    <div className="space-y-1.5">
                      {clinical3DTelemetry.details.map((item, dIdx) => (
                        <div
                          key={dIdx}
                          className="flex items-center justify-between text-xs p-2 bg-slate-50 border border-slate-200"
                        >
                          <span className="font-medium text-slate-700">{item.label || item.socket_id}</span>
                          <span className={`text-[11px] font-bold px-1.5 py-0.5 ${item.is_passed ? "text-emerald-700 bg-emerald-50 border border-emerald-200" : "text-amber-700 bg-amber-50 border border-amber-200"}`}>
                            {item.is_passed ? "Đạt chuẩn" : `${(item.dwell_time || 0).toFixed(1)}s`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  disabled={submitting || isFinalizing}
                  onClick={() => setCancelModalOpen(true)}
                  className="px-3 py-2 border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Thoát phòng thi</span>
                </button>

                {!isLastStation ? (
                  <button
                    type="button"
                    disabled={submitting || isFinalizing}
                    onClick={handleNextStation}
                    className="flex-1 py-2 px-4 bg-[#0A3268] hover:bg-blue-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {submitting && !isFinalizing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <span>Chuyển trạm tiếp theo</span>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting || isFinalizing}
                    onClick={() => setFinishSubmitOpen(true)}
                    className="flex-1 py-2 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    {isFinalizing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Nộp bài thi</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
